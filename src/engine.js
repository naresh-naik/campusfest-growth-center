/*
 * CampusFest Growth Center — calculation engine.
 * Pure functions over the source tables + the user's saved edits. Used by the dashboard AND by the
 * AI analyst's tools, so both always show the same numbers. Runs in the browser and in Node (tests).
 *
 * Definitions (from the dataset's Read me / Field guide):
 *  - every selected date = end of that day in IST; history tables use the latest version <= cutoff
 *  - identified external people: person_type = external, first_seen_at <= cutoff
 *  - registrations: external people's registrations created <= cutoff
 *  - confirmed at doors: latest status at min(cutoff, event start) = confirmed
 *  - VERIFIED ATTENDEE (north star): distinct external person with >= 1 check-in admitted + verified <= cutoff
 *    (repeat check-ins, denied/pending/unverified records, internal/staff/test people excluded)
 *  - impressions / clicks / reported reach / sessions are anonymous EVENTS, never unique people
 *  - spend = net ledger (vendor credits are negative), by activity date
 */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ loading
  function rowsToObjects(t) {
    return t.rows.map((r) => { const o = {}; t.cols.forEach((c, i) => { o[c] = r[i]; }); return o; });
  }

  function load(raw) {
    const base = { meta: raw.meta, dedup: raw.dedup_note };
    ["targets", "campaigns", "daily", "people", "interactions", "registrations", "history", "checkins"].forEach((k) => { base[k] = rowsToObjects(raw[k]); });
    base.personById = new Map(base.people.map((p) => [p.person_id, p]));
    const hist = new Map();
    base.history.slice().sort((a, b) => (a.effective_at < b.effective_at ? -1 : a.effective_at > b.effective_at ? 1 : 0))
      .forEach((h) => { if (!hist.has(h.registration_id)) hist.set(h.registration_id, []); hist.get(h.registration_id).push(h); });
    base.histByReg = hist;
    base.regById = new Map(base.registrations.map((r) => [r.registration_id, r]));
    return base;
  }

  // Merge saved edits (daily rows, campaign fields, targets) onto the source tables.
  function apply(base, edits) {
    edits = edits || {};
    const m = Object.assign({}, base);
    const dEd = edits.daily_edits || [];
    const byId = new Map(base.daily.map((r) => [r.activity_id, r]));
    dEd.forEach((e) => {
      if (e.deleted) { byId.delete(e.activity_id); return; }
      const prev = byId.get(e.activity_id) || {};
      byId.set(e.activity_id, Object.assign({}, prev, clean(e), { edited: true }));
    });
    m.daily = Array.from(byId.values());
    const cEd = new Map((edits.campaign_edits || []).map((e) => [e.campaign_id, e]));
    m.campaigns = base.campaigns.map((c) => Object.assign({}, c, cEd.has(c.campaign_id) ? clean(cEd.get(c.campaign_id)) : {}));
    (edits.campaign_edits || []).forEach((e) => { if (!base.campaigns.find((c) => c.campaign_id === e.campaign_id) && !e.deleted) m.campaigns.push(clean(e)); });
    m.targetOverride = edits.target_override || null;
    m.settings = Object.assign({ assumed_show_rate: 0.72 }, edits.settings || {});
    return m;
  }
  function clean(o) { const r = {}; Object.keys(o).forEach((k) => { if (!["_id", "updated_at", "updated_by", "deleted", "edited"].includes(k)) r[k] = o[k]; }); return r; }

  // ------------------------------------------------------------------ helpers
  const EOD = (date) => (date && date.length === 10 ? date + " 23:59:59" : date);
  function cutoffOf(m, asOf) { return EOD(asOf || m.meta.history_end); }
  function doorsCutoff(m, cutoff) { return cutoff < m.meta.event_starts_at ? cutoff : m.meta.event_starts_at; }
  function isExternal(m, pid) { const p = m.personById.get(pid); return !!p && p.person_type === "external"; }
  function statusAt(m, regId, cutoff) {
    const hs = m.histByReg.get(regId); if (!hs) return null;
    let s = null; for (const h of hs) { if (h.effective_at <= cutoff) s = h.status; else break; } return s;
  }
  const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
  const r3 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000);
  const div = (a, b) => (b ? a / b : null);
  function weekKey(dateStr) { // ISO-like week starting Monday
    const d = new Date(dateStr.slice(0, 10) + "T00:00:00Z"); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10);
  }

  // ------------------------------------------------------------------ core metrics
  function verifiedAdmissions(m, cutoff) {
    return m.checkins.filter((c) => c.result === "admitted" && c.verification === "verified" && c.occurred_at <= cutoff && isExternal(m, c.person_id));
  }

  function funnel(m, asOf) {
    const cutoff = cutoffOf(m, asOf), doors = doorsCutoff(m, cutoff);
    const ident = m.people.filter((p) => p.person_type === "external" && p.first_seen_at <= cutoff);
    const regs = m.registrations.filter((r) => r.registered_at <= cutoff && isExternal(m, r.person_id));
    const status = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0 };
    regs.forEach((r) => { const s = statusAt(m, r.registration_id, doors); if (s) status[s] = (status[s] || 0) + 1; });
    const adm = verifiedAdmissions(m, cutoff);
    const visitors = new Map(); adm.forEach((c) => { if (!visitors.has(c.person_id)) visitors.set(c.person_id, c); });
    const regVisitors = new Set(adm.filter((c) => c.registration_id).map((c) => c.registration_id));
    const walkins = Array.from(visitors.values()).filter((c) => !c.registration_id).length;
    const confirmedRegs = regs.filter((r) => statusAt(m, r.registration_id, doors) === "confirmed");
    const confirmedShowed = confirmedRegs.filter((r) => regVisitors.has(r.registration_id)).length;
    const days = {}; adm.forEach((c) => { const k = c.occurred_at.slice(0, 10); (days[k] = days[k] || new Set()).add(c.person_id); });
    const perDay = {}; Object.keys(days).sort().forEach((k) => { perDay[k] = days[k].size; });
    const bothDays = (() => { const cnt = {}; Object.values(days).forEach((s) => s.forEach((p) => { cnt[p] = (cnt[p] || 0) + 1; })); return Object.values(cnt).filter((n) => n > 1).length; })();
    const spend = m.daily.filter((d) => d.activity_date <= cutoff.slice(0, 10)).reduce((a, d) => a + (+d.marketing_spend_inr || 0), 0);
    const impressions = m.daily.filter((d) => d.activity_date <= cutoff.slice(0, 10)).reduce((a, d) => a + (+d.impressions || 0), 0);
    const nonExternalAdmissions = m.checkins.filter((c) => c.result === "admitted" && c.verification === "verified" && c.occurred_at <= cutoff && !isExternal(m, c.person_id)).length;
    const notAdmitted = new Set(m.checkins.filter((c) => c.occurred_at <= cutoff && isExternal(m, c.person_id) && !(c.result === "admitted" && c.verification === "verified")).map((c) => c.person_id));
    adm.forEach((c) => notAdmitted.delete(c.person_id));
    return {
      as_of: cutoff, doors_snapshot: doors, event_started: cutoff >= m.meta.event_starts_at,
      impressions_events: impressions,
      identified_external_people: ident.length,
      registrations: regs.length,
      status_at_doors: status,
      verified_unique_visitors: visitors.size,
      registered_visitors: visitors.size - walkins, walk_in_visitors: walkins,
      verified_admission_events: adm.length, repeat_admissions: adm.length - visitors.size,
      unique_visitors_by_day: perDay, visitors_both_days: bothDays,
      confirmed_no_shows: cutoff >= m.meta.event_ends_at ? confirmedRegs.length - confirmedShowed : null,
      show_rate_confirmed: cutoff >= m.meta.event_ends_at ? r3(div(confirmedShowed, confirmedRegs.length)) : null,
      reg_per_identified: r3(div(regs.length, ident.filter((p) => p.first_touch_source === "campaign").length)),
      excluded_non_external_admissions: nonExternalAdmissions,
      external_people_denied_or_pending_never_admitted: notAdmitted.size,
      spend_inr: spend,
      cost_per_registration_inr: r1(div(spend, regs.length)),
      cost_per_visitor_inr: r1(div(spend, visitors.size)),
    };
  }

  function campaignMetrics(m, asOf) {
    const cutoff = cutoffOf(m, asOf), doors = doorsCutoff(m, cutoff), day = cutoff.slice(0, 10);
    const adm = verifiedAdmissions(m, cutoff);
    const firstAdm = new Map(); adm.forEach((c) => { if (!firstAdm.has(c.person_id)) firstAdm.set(c.person_id, c); });
    const intx = m.interactions.filter((i) => i.occurred_at <= cutoff && isExternal(m, i.person_id));
    const ended = cutoff >= m.meta.event_ends_at;
    const rows = m.campaigns.map((c) => {
      const id = c.campaign_id;
      const d = m.daily.filter((x) => x.campaign_id === id && x.activity_date <= day);
      const sum = (f) => d.reduce((a, x) => a + (+x[f] || 0), 0);
      const ident = m.people.filter((p) => p.person_type === "external" && p.first_campaign_id === id && p.first_seen_at <= cutoff).length;
      const regs = m.registrations.filter((r) => r.campaign_id === id && r.registered_at <= cutoff && isExternal(m, r.person_id));
      const st = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0 };
      regs.forEach((r) => { const s = statusAt(m, r.registration_id, doors); if (s) st[s]++; });
      const vis = Array.from(firstAdm.values()).filter((x) => x.campaign_id === id).length;
      const people = (evt) => new Set(intx.filter((i) => i.campaign_id === id && i.event_type === evt).map((i) => i.person_id)).size;
      const spend = sum("marketing_spend_inr");
      return {
        campaign_id: id, campaign: c.campaign_name, channel: c.channel, owner: c.owner_name, status: c.status || "completed (2025)",
        spend_inr: spend, impressions_events: sum("impressions"), clicks_events: sum("clicks"),
        reported_reach_sum_not_unique: sum("reported_reach"), landing_page_sessions: sum("landing_page_sessions"), anonymous_registration_starts: sum("registration_starts"),
        identified_people: ident, registrations: regs.length, confirmed_at_doors: st.confirmed, cancelled: st.cancelled, waitlisted: st.waitlisted, interested_only: st.interested,
        verified_visitors: vis,
        ctr: r3(div(sum("clicks"), sum("impressions"))),
        reg_per_identified: r3(div(regs.length, ident)),
        confirm_rate: r3(div(st.confirmed, regs.length)),
        show_rate_confirmed: ended ? r3(div(vis, st.confirmed)) : null,
        cost_per_identified_inr: r1(div(spend, ident)), cost_per_registration_inr: r1(div(spend, regs.length)),
        cost_per_visitor_inr: ended ? r1(div(spend, vis)) : null,
        opted_out_people: people("opted_out"), opt_out_rate: r3(div(people("opted_out"), ident)),
        email_opened_people: people("nurture_email_opened"), questions_people: people("event_question_submitted"),
        budget_inr: c.budget_inr != null ? +c.budget_inr : null, notes: c.notes || "",
      };
    });
    const walk = Array.from(firstAdm.values()).filter((x) => !x.campaign_id).length;
    return { as_of: cutoff, campaigns: rows, unattributed_walk_in_visitors: walk };
  }

  function targetsAt(m, asOf) {
    const cutoff = cutoffOf(m, asOf);
    let t = null; m.targets.forEach((v) => { if (v.effective_at <= cutoff) t = v; });
    if (!t) t = m.targets[0];
    const out = Object.assign({}, t, { source: "dataset target version" });
    if (m.targetOverride) Object.assign(out, clean(m.targetOverride), { source: "edited in Growth Center", target_version: (m.targetOverride.target_version || "Edited plan") });
    return out;
  }

  function overview(m, asOf) {
    const f = funnel(m, asOf), t = targetsAt(m, asOf);
    const proj = projection(m, asOf, f);
    return {
      funnel: f, target: t,
      vs_target: {
        visitors_pct: r3(div(f.verified_unique_visitors, t.unique_external_visitors_goal)),
        registrations_pct: r3(div(f.registrations, t.registration_goal)),
        identified_pct: r3(div(f.identified_external_people, t.identified_external_people_goal)),
        budget_used_pct: r3(div(f.spend_inr, t.marketing_budget_inr)),
      },
      projection: proj,
    };
  }

  // Simple, labelled projection for dates before the event (run-rate; show rate is an ASSUMPTION).
  function projection(m, asOf, f) {
    const cutoff = cutoffOf(m, asOf);
    if (cutoff >= m.meta.event_starts_at) return null;
    const end = new Date(cutoff.slice(0, 10) + "T00:00:00Z"), ev = new Date(m.meta.event_starts_at.slice(0, 10) + "T00:00:00Z");
    const daysLeft = Math.max(0, Math.round((ev - end) / 864e5));
    const from = new Date(end); from.setUTCDate(from.getUTCDate() - 13);
    const fromS = from.toISOString().slice(0, 10) + " 00:00:00";
    const recent = m.registrations.filter((r) => r.registered_at >= fromS && r.registered_at <= cutoff && isExternal(m, r.person_id)).length;
    const rate = recent / 14;
    const projRegs = f.registrations + rate * daysLeft;
    const confirmShare = div(f.status_at_doors.confirmed, f.registrations) || 0;
    const show = m.settings.assumed_show_rate;
    return {
      method: "run-rate: registrations in the last 14 days x days left; x current confirm share; x ASSUMED show rate",
      days_to_event: daysLeft, recent_registrations_per_day: r1(rate),
      projected_registrations: Math.round(projRegs), projected_confirmed: Math.round(projRegs * confirmShare),
      assumed_show_rate: show, projected_verified_visitors_excl_walkins: Math.round(projRegs * confirmShare * show),
      evidence: { observed: ["registrations to date", "recent run-rate", "confirm share"], assumed: ["show rate " + show, "run-rate continues"] },
    };
  }

  function statusBreakdown(m, asOf, campaignId) {
    const cutoff = cutoffOf(m, asOf), doors = doorsCutoff(m, cutoff);
    const regs = m.registrations.filter((r) => r.registered_at <= cutoff && isExternal(m, r.person_id) && (!campaignId || r.campaign_id === campaignId));
    const paths = {}; const st = {};
    regs.forEach((r) => {
      const hs = (m.histByReg.get(r.registration_id) || []).filter((h) => h.effective_at <= doors).map((h) => h.status).join(">");
      paths[hs] = (paths[hs] || 0) + 1;
      const s = statusAt(m, r.registration_id, doors); st[s] = (st[s] || 0) + 1;
    });
    return { as_of: cutoff, snapshot_for_status: doors, campaign_id: campaignId || "all", registrations: regs.length, status: st, status_paths: paths };
  }

  function series(m, opts) {
    opts = opts || {};
    const cutoff = cutoffOf(m, opts.as_of), by = opts.by === "day" ? "day" : "week", cid = opts.campaign_id || null;
    const key = (s) => (by === "day" ? s.slice(0, 10) : weekKey(s));
    const acc = {};
    const add = (k, v) => { acc[k] = (acc[k] || 0) + v; };
    const what = opts.series || "registrations";
    if (what === "registrations") m.registrations.filter((r) => r.registered_at <= cutoff && isExternal(m, r.person_id) && (!cid || r.campaign_id === cid)).forEach((r) => add(key(r.registered_at), 1));
    else if (what === "identified") m.people.filter((p) => p.person_type === "external" && p.first_seen_at <= cutoff && (!cid || p.first_campaign_id === cid)).forEach((p) => add(key(p.first_seen_at), 1));
    else if (what === "spend") m.daily.filter((d) => d.activity_date <= cutoff.slice(0, 10) && (!cid || d.campaign_id === cid)).forEach((d) => add(key(d.activity_date), +d.marketing_spend_inr || 0));
    else if (what === "impressions") m.daily.filter((d) => d.activity_date <= cutoff.slice(0, 10) && (!cid || d.campaign_id === cid)).forEach((d) => add(key(d.activity_date), +d.impressions || 0));
    else if (what === "visitors") { const seen = new Set(); verifiedAdmissions(m, cutoff).sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1)).forEach((c) => { if (!seen.has(c.person_id) && (!cid || c.campaign_id === cid)) { seen.add(c.person_id); add(key(c.occurred_at), 1); } }); }
    else throw new Error("unknown series: " + what);
    return { series: what, by, campaign_id: cid || "all", as_of: cutoff, points: Object.keys(acc).sort().map((k) => ({ period: k, value: acc[k] })) };
  }

  function engagementEffects(m) {
    const cutoff = cutoffOf(m), doors = doorsCutoff(m, cutoff);
    const vis = new Set(verifiedAdmissions(m, cutoff).filter((c) => c.registration_id).map((c) => c.registration_id));
    const byPerson = (evt) => new Set(m.interactions.filter((i) => i.event_type === evt).map((i) => i.person_id));
    const sent = byPerson("nurture_email_sent"), opened = byPerson("nurture_email_opened"), q = byPerson("event_question_submitted"), bro = byPerson("brochure_download");
    const conf = m.registrations.filter((r) => isExternal(m, r.person_id) && statusAt(m, r.registration_id, doors) === "confirmed");
    const grp = (fn) => { const g = {}; conf.forEach((r) => { const k = fn(r); g[k] = g[k] || { confirmed: 0, attended: 0 }; g[k].confirmed++; if (vis.has(r.registration_id)) g[k].attended++; }); Object.values(g).forEach((v) => { v.show_rate = r3(v.attended / v.confirmed); }); return g; };
    const lead = (r) => { const d = (new Date(m.meta.event_starts_at.slice(0, 10)) - new Date(r.registered_at.slice(0, 10))) / 864e5; return d <= 7 ? "0-7 days" : d <= 14 ? "8-14 days" : d <= 28 ? "15-28 days" : d <= 60 ? "29-60 days" : "61+ days"; };
    return {
      note: "Observational comparisons among CONFIRMED external registrants (show = verified visit). Correlation, not proof of cause.",
      by_nurture_email: grp((r) => (opened.has(r.person_id) ? "opened" : sent.has(r.person_id) ? "sent, not opened" : "never sent")),
      by_question_submitted: grp((r) => (q.has(r.person_id) ? "asked a question" : "did not ask")),
      by_brochure_download: grp((r) => (bro.has(r.person_id) ? "downloaded brochure" : "no download")),
      by_registration_lead_time: grp(lead),
    };
  }

  // Ranked findings for "what needs attention"
  function diagnose(m, asOf) {
    const f = funnel(m, asOf), cm = campaignMetrics(m, asOf), t = targetsAt(m, asOf);
    const out = [];
    const ended = f.as_of >= m.meta.event_ends_at;
    const blend = ended ? f.cost_per_visitor_inr : f.cost_per_registration_inr;
    const key = ended ? "cost_per_visitor_inr" : "cost_per_registration_inr";
    cm.campaigns.forEach((c) => {
      if (c[key] != null && blend && c[key] > 1.5 * blend) out.push({ severity: "high", campaign: c.campaign, finding: `Costs ₹${Math.round(c[key])} per ${ended ? "verified visitor" : "registration"}, ${(c[key] / blend).toFixed(1)}x the blended ₹${Math.round(blend)}`, action: "Cut or narrow targeting; move budget to the cheapest reliable channel" });
      if (ended && c.show_rate_confirmed != null && f.show_rate_confirmed && c.show_rate_confirmed < f.show_rate_confirmed - 0.1) out.push({ severity: "high", campaign: c.campaign, finding: `Only ${Math.round(c.show_rate_confirmed * 100)}% of confirmed registrants showed up (all campaigns: ${Math.round(f.show_rate_confirmed * 100)}%)`, action: "Reconfirm before the event; prefer group or peer acquisition" });
      if (c.opt_out_rate != null && c.opt_out_rate > 0.08) out.push({ severity: "medium", campaign: c.campaign, finding: `Opt-out rate ${Math.round(c.opt_out_rate * 100)}% of identified people`, action: "Reduce message frequency; review audience fit" });
    });
    if (f.status_at_doors.waitlisted) out.push({ severity: ended ? "high" : "medium", campaign: "All", finding: `${f.status_at_doors.waitlisted} registrants waitlisted at doors${ended ? "; none was admitted" : ""}`, action: "Release waitlist seats when confirmed people do not reconfirm" });
    if (ended && f.confirmed_no_shows) out.push({ severity: "high", campaign: "All", finding: `${f.confirmed_no_shows} confirmed registrants never came (${Math.round((1 - f.show_rate_confirmed) * 100)}%)`, action: "Reminder and reconfirmation protocol; group commitment" });
    const gap = t.unique_external_visitors_goal - f.verified_unique_visitors;
    if (ended && gap > 0) out.push({ severity: "medium", campaign: "All", finding: `Verified visitors ${f.verified_unique_visitors} vs goal ${t.unique_external_visitors_goal} (${gap} short)`, action: "See the campaign and show-up findings above" });
    const post = m.daily.filter((d) => d.activity_date > m.meta.event_ends_at.slice(0, 10)).reduce((a, d) => a + (+d.marketing_spend_inr || 0), 0);
    if (post) out.push({ severity: "low", campaign: "All", finding: `${post < 0 ? "−" : ""}₹${Math.abs(post).toLocaleString("en-IN")} net ledger postings dated after the event (vendor credits included)`, action: "Check accruals; exclude from acquisition cost if not campaign activity" });
    const rank = { high: 0, medium: 1, low: 2 };
    return { as_of: f.as_of, basis: ended ? "post-event (verified visitors)" : "pre-event (registrations; show-up not yet observable)", findings: out.sort((a, b) => rank[a.severity] - rank[b.severity]) };
  }

  // ------------------------------------------------------------------ safe ad-hoc aggregation (for unfamiliar questions)
  const AGG_TABLES = {
    people: { time: "first_seen_at", fields: ["person_id", "person_type", "first_touch_source", "first_campaign_id"] },
    registrations: { time: "registered_at", fields: ["registration_id", "person_id", "campaign_id", "person_type", "status_at_doors"] },
    checkins: { time: "occurred_at", fields: ["event_id", "person_id", "registration_id", "campaign_id", "result", "verification", "source", "person_type"] },
    interactions: { time: "occurred_at", fields: ["interaction_id", "person_id", "campaign_id", "event_type", "person_type"] },
    daily: { time: "activity_date", fields: ["activity_id", "campaign_id", "platform", "impressions", "clicks", "reported_reach", "landing_page_sessions", "registration_starts", "marketing_spend_inr"] },
  };
  function aggregate(m, spec) {
    spec = spec || {};
    const tdef = AGG_TABLES[spec.table]; if (!tdef) throw new Error("table must be one of " + Object.keys(AGG_TABLES).join(", "));
    const cutoff = cutoffOf(m, spec.as_of), doors = doorsCutoff(m, cutoff);
    let rows = (spec.table === "daily" ? m.daily : m[spec.table]).filter((r) => String(r[tdef.time]) <= (spec.table === "daily" ? cutoff.slice(0, 10) : cutoff));
    if (spec.from) rows = rows.filter((r) => String(r[tdef.time]) >= spec.from);
    const derive = (r, f) => {
      if (f === "person_type") { const p = m.personById.get(r.person_id); return p ? p.person_type : null; }
      if (f === "status_at_doors") return statusAt(m, r.registration_id, doors);
      if (f === "date") return String(r[tdef.time]).slice(0, 10);
      if (f === "hour") return String(r[tdef.time]).slice(11, 13);
      if (f === "week") return weekKey(String(r[tdef.time]));
      if (f === "weekday") return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][(new Date(String(r[tdef.time]).slice(0, 10) + "T00:00:00Z").getUTCDay() + 6) % 7];
      if (!tdef.fields.includes(f)) throw new Error(`unknown field '${f}' for ${spec.table}. Fields: ${tdef.fields.concat(["date", "hour", "week", "weekday"]).join(", ")}`);
      return r[f];
    };
    (spec.filters || []).forEach((fl) => {
      const op = fl.op || "=="; const v = fl.value;
      rows = rows.filter((r) => { const x = derive(r, fl.field);
        if (op === "==") return x == v; if (op === "!=") return x != v; if (op === "in") return (v || []).includes(x);
        if (op === "is_null") return x == null || x === ""; if (op === "not_null") return !(x == null || x === "");
        if (op === ">=") return x >= v; if (op === "<=") return x <= v; if (op === ">") return x > v; if (op === "<") return x < v;
        throw new Error("unsupported op " + op); });
    });
    const metric = spec.metric || "count";
    const val = (grp) => {
      if (metric === "count") return grp.length;
      if (metric === "count_distinct") return new Set(grp.map((r) => derive(r, spec.metric_field))).size;
      if (metric === "sum") return grp.reduce((a, r) => a + (+derive(r, spec.metric_field) || 0), 0);
      if (metric === "avg") return r3(grp.reduce((a, r) => a + (+derive(r, spec.metric_field) || 0), 0) / (grp.length || 1));
      throw new Error("metric must be count, count_distinct, sum or avg");
    };
    if (!spec.group_by) return { table: spec.table, as_of: cutoff, rows_matched: rows.length, metric, metric_field: spec.metric_field || null, value: val(rows) };
    const g = new Map(); rows.forEach((r) => { const k = derive(r, spec.group_by); if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
    const groups = Array.from(g.entries()).map(([k, v]) => ({ group: k, value: val(v) })).sort((a, b) => b.value - a.value).slice(0, Math.min(+spec.limit || 40, 100));
    return { table: spec.table, as_of: cutoff, group_by: spec.group_by, metric, metric_field: spec.metric_field || null, groups, groups_total: g.size };
  }

  // ------------------------------------------------------------------ 2027 forecast (port of analysis/growth_model.py; same outputs)
  const HIST = {
    Squads: { a: 1170 / 1350, b: 1085 / 1170, s: 940 / 1085 }, Organic: { a: 250 / 290, b: 225 / 250, s: 195 / 225 },
    Paid: { b: 580 / 680 }, Referral: { a: 350 / 410, b: 320 / 350, s: 275 / 320 },
  };
  const SCEN = {
    squad_cpi: [85, 68, 56], organic_cpi: [54, 48, 44], paid_cpi: [110, 90, 75], paid_reg_rate: [0.708, 0.75, 0.78], paid_show: [0.586, 0.62, 0.65],
    k_referral: [0.15, 0.22, 0.28], referral_cpi: [30, 30, 30], walkins: [100, 125, 150], noshow_cut: [0.15, 0.30, 0.40], waitlist_recover: [0.30, 0.50, 0.60],
    tomorrow_rate: [0.02, 0.05, 0.08], overlap: [0.20, 0.15, 0.10],
  };
  const BUDGET = { Squads: 175000, "Plus-One": 30000, "Doors-Open": 15000, Paid: 40000, Organic: 15000, Tomorrow: 10000, Reserve: 15000 };
  const DAY1 = 1430 / 2050, WAITLIST = 88 / 2800, VENUE_CAP = 2800;
  function scenario(name) { const i = { conservative: 0, base: 1, stretch: 2 }[name || "base"]; const p = {}; Object.keys(SCEN).forEach((k) => { p[k] = SCEN[k][i == null ? 1 : i]; }); return p; }
  function forecast(overrides, budgetOverrides, venueCap) {
    const p = Object.assign(scenario(overrides && overrides.scenario), overrides || {});
    const bud = Object.assign({}, BUDGET, budgetOverrides || {});
    const cap = venueCap || VENUE_CAP;
    const ch = {};
    const chan = (n, I, a, b, s) => { const reg = I * a, conf = reg * b; ch[n] = { identified: I, registrations: reg, confirmed: conf, visitors_pre: conf * s }; };
    chan("Squads", bud.Squads / p.squad_cpi, HIST.Squads.a, HIST.Squads.b, HIST.Squads.s);
    chan("Organic", bud.Organic / p.organic_cpi, HIST.Organic.a, HIST.Organic.b, HIST.Organic.s);
    chan("Paid", bud.Paid / p.paid_cpi, p.paid_reg_rate, HIST.Paid.b, p.paid_show);
    const baseRegs = Object.values(ch).reduce((a, c) => a + c.registrations, 0);
    chan("Plus-One", Math.min(p.k_referral * baseRegs, bud["Plus-One"] / p.referral_cpi), HIST.Referral.a, HIST.Referral.b, HIST.Referral.s);
    const regs = Object.values(ch).reduce((a, c) => a + c.registrations, 0), conf = Object.values(ch).reduce((a, c) => a + c.confirmed, 0), vpre = Object.values(ch).reduce((a, c) => a + c.visitors_pre, 0);
    const d1 = (conf - vpre) * p.noshow_cut, d2 = regs * WAITLIST * p.waitlist_recover * (vpre / conf);
    const ov = p.overlap * (ch["Plus-One"].visitors_pre + ch.Paid.visitors_pre);
    const pre = vpre + d1 + d2 - ov + p.walkins, tom = DAY1 * pre * p.tomorrow_rate, total = pre + tom;
    const budget = Object.values(bud).reduce((a, b) => a + b, 0);
    const round = (o) => { const r = {}; Object.keys(o).forEach((k) => { r[k] = Math.round(o[k]); }); return r; };
    return {
      assumptions: p, budget_inr: bud, budget_total_inr: budget, venue_daily_cap: cap,
      channels: Object.fromEntries(Object.entries(ch).map(([k, v]) => [k, round(v)])),
      registrations: Math.round(regs), confirmed: Math.round(conf),
      doors_open_recovered: Math.round(d1 + d2), overlap_haircut: -Math.round(ov), walkins: p.walkins, tomorrow_pass: Math.round(tom),
      verified_unique_visitors: Math.round(total), cost_per_visitor_inr: r1(budget / total),
      day1_load: Math.round(DAY1 * pre), capacity_ceiling_unique: Math.round(cap / DAY1), over_capacity: DAY1 * pre > cap,
      note: "Same formulas as analysis/growth_model.py and growth-model.xlsx. 2025 channel rates are OBSERVED; cost-per-person, k, no-show cut, tomorrow rate and overlap are ASSUMPTIONS.",
    };
  }

  // Tripwire evaluation for a 2027 bet
  function betStatus(b) {
    const v = b.reading; if (v == null || v === "" || isNaN(+v)) return { state: "no reading", text: "No reading yet" };
    const x = +v, lowerBetter = b.direction === "lower";
    const good = lowerBetter ? x <= +b.scale : x >= +b.scale, bad = lowerBetter ? x > +b.stop : x < +b.stop;
    if (good) return { state: "scale", text: b.then_scale || "Scale" };
    if (bad) return { state: "stop", text: b.then_stop || "Stop" };
    return { state: "change", text: b.then_change || "Change" };
  }

  function dictionary() {
    return {
      tables: Object.fromEntries(Object.entries(AGG_TABLES).map(([k, v]) => [k, v.fields.concat(["date", "hour", "week", "weekday"])])),
      not_in_data: ["college / university of a person", "city, location or distance travelled", "age, gender, course, year of study", "ticket price or revenue (entry is free)",
        "unique reach across days (only daily platform-reported reach)", "sponsor cash or payments (sponsor dataset not loaded here)", "reasons why someone did not attend", "survey or satisfaction data"],
      definitions: {
        verified_attendee: "distinct external person with an admitted + verified check-in; repeat check-ins counted once",
        confirmed_at_doors: "latest registration status at event start (12 Apr 2025 10:00 IST) = confirmed",
        show_rate: "verified registered attendees / confirmed at doors (only after the event)",
        reach: "platform-reported daily reach; summing days double-counts people",
        spend: "net ledger postings by activity date; vendor credits are negative",
        attribution: "check-in campaign_id = registration campaign = first-touch campaign for every verified visitor in this dataset",
      },
    };
  }

  const api = { load, apply, funnel, campaignMetrics, targetsAt, overview, statusBreakdown, series, engagementEffects, diagnose, aggregate, forecast, scenario, betStatus, dictionary, BUDGET, SCEN };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GC = api;
})(typeof window !== "undefined" ? window : globalThis);
