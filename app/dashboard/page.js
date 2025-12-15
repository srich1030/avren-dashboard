"use client";

import { useEffect, useState } from "react";

const ORG_ID = "local-dev";
const BACKEND_BASE =
  process.env.NEXT_PUBLIC_AVREN_BACKEND || "http://localhost:4000";

async function api(path) {
  const url = `${BACKEND_BASE}${path}`;
  const res = await fetch(url, {
    credentials: "include"
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `HTTP ${res.status} ${res.statusText} - ${text || "request failed"}`
    );
  }

  return res.json();
}

function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
}

function formatDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString([], {
    month: "short",
    day: "numeric"
  });
}

function buildMaturity(summary) {
  const total = summary?.totalEvents || 0;
  const tools = summary?.uniqueTools || 0;
  const workflows = (() => {
    const events = summary?.rawEvents || [];
    const set = new Set();
    events.forEach((e) => {
      const w = (e.workflow || "").trim();
      if (w) set.add(w);
    });
    return set.size;
  })();

  if (!total) {
    return {
      score: 0,
      level: "No data yet",
      note: "No events so far. Treat this as a clean baseline."
    };
  }

  if (total < 15) {
    return {
      score: 25,
      level: "Early pilot",
      note: "A few AI sessions are happening. Pick one workflow and make it consistent."
    };
  }

  if (tools >= 2 && workflows >= 2 && total >= 40 && total < 120) {
    return {
      score: 55,
      level: "Growing usage",
      note: "Multiple tools and workflows. Time to capture what works in simple playbooks."
    };
  }

  if (tools >= 3 && workflows >= 3 && total >= 120) {
    return {
      score: 80,
      level: "Strong adoption",
      note: "AI is embedded across several workflows. Next focus is governance and consistency."
    };
  }

  return {
    score: 40,
    level: "Regular usage",
    note: "AI is part of the toolkit. The opportunity is to standardize prompts and patterns."
  };
}

function buildTrend(summary) {
  const eventsByDay = Array.isArray(summary?.eventsByDay)
    ? summary.eventsByDay
    : [];

  if (!eventsByDay.length) {
    return {
      bars: [],
      label:
        "Not enough data yet to draw a pattern. Once there are events on most days, you will see a simple activity bar here."
    };
  }

  const maxCount = eventsByDay.reduce(
    (max, d) => Math.max(max, d.count || 0),
    0
  );

  const bars = eventsByDay.map((d) => ({
    date: d.date,
    count: d.count || 0,
    height: maxCount > 0 ? Math.max(4, (d.count / maxCount) * 36) : 4
  }));

  return {
    bars,
    label: "Higher columns mean more AI events that day in this window."
  };
}

function explainEvent(evt) {
  if (!evt) {
    return "Select a session in the table to see why Avren rated it that way.";
  }

  const parts = [];
  const risk = (evt.risk || "unknown").toLowerCase();
  const wf = (evt.workflow || "Unlabeled").toLowerCase();
  const domain = evt.domain || "";
  const tool = evt.tool || "Unknown AI tool";

  if (risk === "high") {
    parts.push(
      "Marked as high risk because this session looked like structured or potentially sensitive work."
    );
  } else if (risk === "medium") {
    parts.push(
      "Marked as medium risk. This usually means real work is flowing through the AI tool but content does not clearly look highly sensitive."
    );
  } else if (risk === "low") {
    parts.push(
      "Marked as low risk. These sessions typically look like drafting or light research."
    );
  } else {
    parts.push(
      "Risk is unknown. Avren did not see enough signals to categorize this session."
    );
  }

  if (evt.isShadow) {
    parts.push(
      "This came from a tool Avren does not recognize yet. That is counted as shadow AI."
    );
  }

  if (wf.includes("support") || wf.includes("ticket")) {
    parts.push("Workflow tagging suggests this was support or ticket work.");
  } else if (wf.includes("analysis") || wf.includes("data")) {
    parts.push("Workflow tagging suggests analysis or data work.");
  } else if (wf.includes("coding")) {
    parts.push("Workflow tagging suggests coding or technical work.");
  } else if (wf.includes("writing") || wf.includes("draft")) {
    parts.push("Workflow tagging suggests writing or drafting work.");
  }

  if (domain.endsWith(".ai")) {
    parts.push("The domain looks like an AI first product (top level .ai).");
  }

  parts.push(
    `Tool seen: ${tool}. Domain: ${domain || "unknown domain"}. These signals combine into the final risk tag.`
  );

  return parts.join(" ");
}

export default function DashboardPage() {
  const [view, setView] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState("default");
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState(null);
  const [selectedEventIndex, setSelectedEventIndex] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const teamsRes = await api(
          `/orgs/${encodeURIComponent(ORG_ID)}/teams`
        );

        if (cancelled) return;

        const teamList = Array.isArray(teamsRes.teams)
          ? teamsRes.teams
          : [];
        setTeams(teamList);

        const hasDefault = teamList.some((t) => t.teamId === "default");
        const initialTeam = hasDefault
          ? "default"
          : teamList[0]?.teamId || "default";

        setSelectedTeamId(initialTeam);

        const summaryRes = await api(
          `/orgs/${encodeURIComponent(
            ORG_ID
          )}/teams/${encodeURIComponent(initialTeam)}/summary?days=${days}`
        );

        if (cancelled) return;
        setSummary(summaryRes);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError(e.message || "Failed to load dashboard");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function reloadSummary() {
      try {
        setLoading(true);
        setError(null);
        const summaryRes = await api(
          `/orgs/${encodeURIComponent(
            ORG_ID
          )}/teams/${encodeURIComponent(selectedTeamId)}/summary?days=${days}`
        );
        if (cancelled) return;
        setSummary(summaryRes);
        setSelectedEventIndex(null);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError(e.message || "Failed to load summary");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    reloadSummary();

    return () => {
      cancelled = true;
    };
  }, [selectedTeamId, days]);

  const totalEvents = summary?.totalEvents || 0;
  const uniqueUsers = summary?.uniqueUsers || 0;
  const uniqueTools = summary?.uniqueTools || 0;
  const shadowEvents = summary?.shadowEvents || 0;
  const saturationScore = summary?.saturationScore || 0;
  const riskCounts = summary?.riskCounts || {
    low: 0,
    medium: 0,
    high: 0,
    unknown: 0
  };

  const shadowRate =
    totalEvents > 0 ? Math.round((shadowEvents / totalEvents) * 100) : 0;

  const maturity = buildMaturity(summary);
  const trend = buildTrend(summary);

  const events = (summary?.rawEvents || [])
    .slice()
    .sort((a, b) => {
      const ta = Date.parse(a.timestamp || "") || 0;
      const tb = Date.parse(b.timestamp || "") || 0;
      return tb - ta;
    });

  const recentEvents = events.slice(0, 60);
  const selectedEvent =
    selectedEventIndex != null ? recentEvents[selectedEventIndex] : null;

  if (view === "exposure") {
    return (
      <ExposureView
        orgId={ORG_ID}
        teamId={selectedTeamId}
        days={days}
        loading={loading}
        error={error}
        summary={summary}
        events={events}
        teams={teams}
        setDays={setDays}
        setSelectedTeamId={setSelectedTeamId}
        setView={setView}
      />
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top left, #e0ecff 0, #f9fafb 40%, #f3f4f6 100%)",
        padding: "24px 16px",
        display: "flex",
        justifyContent: "center"
      }}
    >
      <div style={{ width: "100%", maxWidth: 1120 }}>
        {/* Top bar */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: 20,
            padding: "14px 18px",
            marginBottom: 16,
            boxShadow: "0 14px 40px rgba(15,23,42,0.10)",
            border: "1px solid #e5e7eb",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                background:
                  "conic-gradient(from 210deg, #22c55e, #16a34a, #22c55e)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 16
              }}
            >
              A
            </div>
            <div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: "-0.01em"
                }}
              >
                Avren team dashboard
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "#6b7280"
                }}
              >
                High level AI usage for your team. No prompts, just behavior.
              </div>
            </div>
            <span
              style={{
                marginLeft: 8,
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 999,
                background: "#f97316",
                color: "white",
                fontWeight: 500
              }}
            >
              Local preview
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontSize: 12
            }}
          >
            <div>
              <strong>Org</strong>{" "}
              <span style={{ color: "#4b5563" }}>{ORG_ID}</span>
            </div>
            <div>
              <strong>Team</strong>{" "}
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value || "default")}
                style={{
                  borderRadius: 999,
                  border: "1px solid #e5e7eb",
                  padding: "4px 12px",
                  fontSize: 12,
                  background: "#ffffff"
                }}
              >
                {teams.length === 0 && (
                  <option value="default">default</option>
                )}
                {teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.teamId}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div
                style={{
                  display: "inline-flex",
                  borderRadius: 999,
                  border: "1px solid #e5e7eb",
                  overflow: "hidden"
                }}
              >
                <button
                  type="button"
                  onClick={() => setView("overview")}
                  style={{
                    border: "none",
                    padding: "4px 10px",
                    fontSize: 11,
                    cursor: "pointer",
                    background:
                      view === "overview" ? "#2563eb" : "#ffffff",
                    color: view === "overview" ? "#ffffff" : "#374151"
                  }}
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => setView("exposure")}
                  style={{
                    border: "none",
                    padding: "4px 10px",
                    fontSize: 11,
                    cursor: "pointer",
                    background:
                      view === "exposure" ? "#2563eb" : "#ffffff",
                    color: view === "exposure" ? "#ffffff" : "#374151"
                  }}
                >
                  Risk view
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Error / loading */}
        {error && (
          <div
            style={{
              marginBottom: 12,
              padding: "8px 10px",
              borderRadius: 10,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              fontSize: 12,
              color: "#b91c1c"
            }}
          >
            Failed to load data from backend: {error}
          </div>
        )}

        {/* Snapshot card */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: 20,
            padding: "14px 18px",
            boxShadow: "0 12px 32px rgba(15,23,42,0.06)",
            border: "1px solid #e5e7eb",
            marginBottom: 14
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              marginBottom: 10,
              gap: 12
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 600,
                  marginBottom: 2
                }}
              >
                Team AI snapshot · {selectedTeamId}
              </div>
              <div style={{ fontSize: 12, color: "#6b7280" }}>
                AI usage across the last {days} days for this team.
              </div>
            </div>
            <div style={{ textAlign: "right", fontSize: 12 }}>
              <span style={{ color: "#6b7280", marginRight: 6 }}>Window</span>
              <div
                style={{
                  display: "inline-flex",
                  borderRadius: 999,
                  border: "1px solid #e5e7eb",
                  overflow: "hidden"
                }}
              >
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    style={{
                      border: "none",
                      padding: "3px 10px",
                      fontSize: 11,
                      cursor: "pointer",
                      background: d === days ? "#2563eb" : "#ffffff",
                      color: d === days ? "#ffffff" : "#374151"
                    }}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* chips */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 10
            }}
          >
            <span
              style={{
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                background: "#eff6ff",
                border: "1px solid #dbeafe",
                color: "#1d4ed8",
                fontWeight: 500
              }}
            >
              <strong>{totalEvents}</strong> events
            </span>
            <span
              style={{
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
                color: "#4b5563"
              }}
            >
              <strong>{uniqueUsers}</strong> active people
            </span>
            <span
              style={{
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
                color: "#4b5563"
              }}
            >
              <strong>{uniqueTools}</strong> tools
            </span>
            <span
              style={{
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#b91c1c"
              }}
            >
              <strong>{shadowEvents}</strong> shadow AI events
            </span>
            <span
              style={{
                borderRadius: 999,
                padding: "3px 9px",
                fontSize: 11,
                background: "#ecfdf5",
                border: "1px solid #bbf7d0",
                color: "#16a34a"
              }}
            >
              Saturation <strong>{saturationScore}</strong> / 100
            </span>
          </div>

          {/* main metrics grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.8fr 1.4fr",
              gap: 14
            }}
          >
            {/* left: metrics + trend */}
            <div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                  gap: 10,
                  marginBottom: 10
                }}
              >
                <div
                  style={{
                    borderRadius: 14,
                    border: "1px solid #e5e7eb",
                    background: "#f9fafb",
                    padding: "8px 10px",
                    fontSize: 11
                  }}
                >
                  <div style={{ color: "#6b7280" }}>Total events</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 600,
                      color: "#111827"
                    }}
                  >
                    {totalEvents}
                  </div>
                  <div style={{ color: "#6b7280", marginTop: 2 }}>
                    Last {days} days from this team.
                  </div>
                </div>
                <div
                  style={{
                    borderRadius: 14,
                    border: "1px solid #e5e7eb",
                    background: "#f9fafb",
                    padding: "8px 10px",
                    fontSize: 11
                  }}
                >
                  <div style={{ color: "#6b7280" }}>Active people</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 600,
                      color: "#111827"
                    }}
                  >
                    {uniqueUsers}
                  </div>
                  <div style={{ color: "#6b7280", marginTop: 2 }}>
                    Unique users that touched AI.
                  </div>
                </div>
                <div
                  style={{
                    borderRadius: 14,
                    border: "1px solid #e5e7eb",
                    background: "#ecfdf5",
                    padding: "8px 10px",
                    fontSize: 11
                  }}
                >
                  <div style={{ color: "#15803d" }}>AI saturation</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 600,
                      color: "#166534"
                    }}
                  >
                    {saturationScore} / 100
                  </div>
                  <div style={{ color: "#166534", marginTop: 2 }}>
                    {saturationScore === 0
                      ? "No AI usage yet. This is your baseline."
                      : saturationScore <= 25
                      ? "Light usage. Focus on one or two repeat workflows."
                      : saturationScore <= 60
                      ? "Steady usage. Time to standardize prompts."
                      : saturationScore <= 85
                      ? "Strong usage. Next: guardrails and consistency."
                      : "High saturation. Focus on optimization and policy."}
                  </div>
                </div>
                <div
                  style={{
                    borderRadius: 14,
                    border: "1px solid #e5e7eb",
                    background: "#fef2f2",
                    padding: "8px 10px",
                    fontSize: 11
                  }}
                >
                  <div style={{ color: "#b91c1c" }}>Shadow AI</div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 600,
                      color: "#b91c1c"
                    }}
                  >
                    {shadowRate}%
                  </div>
                  <div style={{ color: "#b91c1c", marginTop: 2 }}>
                    {shadowRate === 0
                      ? "Everything is landing in known tools."
                      : shadowRate <= 20
                      ? "Some usage in unknown tools. Worth reviewing."
                      : "Lots of usage in unknown tools. Time for guidance."}
                  </div>
                </div>
              </div>

              {/* Trend */}
              <div
                style={{
                  marginTop: 4,
                  borderRadius: 12,
                  border: "1px dashed #e5e7eb",
                  padding: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: 10
                }}
              >
                <div style={{ fontSize: 11, color: "#4b5563", flex: 0.9 }}>
                  <div style={{ fontWeight: 500, marginBottom: 2 }}>
                    Activity trend
                  </div>
                  <div>{trend.label}</div>
                </div>
                <div
                  style={{
                    flex: 1.1,
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 3,
                    height: 40
                  }}
                >
                  {trend.bars.map((b) => (
                    <div
                      key={b.date}
                      style={{
                        flex: 1,
                        borderRadius: "6px 6px 0 0",
                        background: "#e5e7eb",
                        overflow: "hidden"
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          height: `${b.height}px`,
                          background:
                            b.count ===
                            Math.max(
                              ...trend.bars.map((x) => x.count || 0)
                            )
                              ? "#dbeafe"
                              : "#eff6ff"
                        }}
                      ></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* right: risk profile + maturity */}
            <div>
              <div
                style={{
                  marginBottom: 10,
                  borderRadius: 14,
                  border: "1px solid #e5e7eb",
                  padding: "10px 11px",
                  background: "#f9fafb"
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 4
                  }}
                >
                  Risk profile
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {[
                    ["low", "Low"],
                    ["medium", "Medium"],
                    ["high", "High"],
                    ["unknown", "Unknown"]
                  ].map(([key, label]) => {
                    const count = riskCounts[key] || 0;
                    const pct =
                      totalEvents > 0
                        ? Math.round((count / totalEvents) * 100)
                        : 0;
                    const baseStyle = {
                      borderRadius: 999,
                      padding: "2px 8px",
                      fontSize: 10,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      border: "1px solid transparent"
                    };
                    let style = {};
                    if (key === "low") {
                      style = {
                        ...baseStyle,
                        background: "#ecfdf5",
                        borderColor: "#bbf7d0",
                        color: "#15803d"
                      };
                    } else if (key === "medium") {
                      style = {
                        ...baseStyle,
                        background: "#fffbeb",
                        borderColor: "#fed7aa",
                        color: "#92400e"
                      };
                    } else if (key === "high") {
                      style = {
                        ...baseStyle,
                        background: "#fef2f2",
                        borderColor: "#fecaca",
                        color: "#b91c1c"
                      };
                    } else {
                      style = {
                        ...baseStyle,
                        background: "#eef2ff",
                        borderColor: "#c7d2fe",
                        color: "#4338ca"
                      };
                    }
                    return (
                      <span key={key} style={style}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "999px",
                            background:
                              key === "low"
                                ? "#22c55e"
                                : key === "medium"
                                ? "#f97316"
                                : key === "high"
                                ? "#ef4444"
                                : "#6366f1"
                          }}
                        ></span>
                        {label} · {count}{" "}
                        {totalEvents ? `(${pct}% of events)` : ""}
                      </span>
                    );
                  })}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "#6b7280",
                    marginTop: 6
                  }}
                >
                  These are event level risk tags, not incident severity. High
                  means the session looked like structured or sensitive work.
                </div>
              </div>

              <div
                style={{
                  borderRadius: 14,
                  border: "1px solid #e5e7eb",
                  padding: "10px 11px",
                  background: "#f9fafb"
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 2
                  }}
                >
                  AI maturity for this team
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 600,
                        color: "#111827"
                      }}
                    >
                      {maturity.level}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "#6b7280",
                        marginTop: 4
                      }}
                    >
                      {maturity.note}
                    </div>
                  </div>
                  <div
                    style={{
                      minWidth: 120,
                      textAlign: "right",
                      fontSize: 11
                    }}
                  >
                    <div style={{ color: "#6b7280" }}>Maturity score</div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 600,
                        color: "#16a34a"
                      }}
                    >
                      {maturity.score} / 100
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Top tools + guidance */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.6fr 1.4fr",
            gap: 14,
            marginBottom: 14
          }}
        >
          {/* Top tools */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              boxShadow: "0 10px 26px rgba(15,23,42,0.06)",
              border: "1px solid #e5e7eb"
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                marginBottom: 6
              }}
            >
              <div>
                <div
                  style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}
                >
                  Top tools
                </div>
                <div style={{ fontSize: 12, color: "#6b7280" }}>
                  Where this team actually uses AI in this window.
                </div>
              </div>
            </div>
            <TopToolsTable summary={summary} />
          </div>

          {/* Guidance */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              boxShadow: "0 10px 26px rgba(15,23,42,0.06)",
              border: "1px solid #e5e7eb"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 4
              }}
            >
              Suggested focus for the next two weeks
            </div>
            <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 6 }}>
              Short, concrete moves based on how this team uses AI today.
            </div>
            <Recommendations summary={summary} />
          </div>
        </div>

        {/* Recent sessions */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: 20,
            padding: "14px 16px",
            boxShadow: "0 10px 26px rgba(15,23,42,0.06)",
            border: "1px solid #e5e7eb",
            marginBottom: 16
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              marginBottom: 8
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  marginBottom: 2
                }}
              >
                Recent AI sessions
              </div>
              <div style={{ fontSize: 12, color: "#6b7280" }}>
                Last {recentEvents.length || 0} events for this team. Click a
                row to see why it was rated that way.
              </div>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.7fr 1.3fr",
              gap: 14
            }}
          >
            {/* table */}
            <div
              style={{
                borderRadius: 14,
                border: "1px solid #e5e7eb",
                overflow: "hidden",
                maxHeight: 260,
                display: "flex",
                flexDirection: "column"
              }}
            >
              <div
                style={{
                  overflow: "auto",
                  flex: 1
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 11
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f9fafb",
                        borderBottom: "1px solid #e5e7eb"
                      }}
                    >
                      <th
                        style={{
                          textAlign: "left",
                          padding: "6px 8px",
                          width: "17%"
                        }}
                      >
                        Time
                      </th>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "6px 8px",
                          width: "23%"
                        }}
                      >
                        Tool
                      </th>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "6px 8px",
                          width: "28%"
                        }}
                      >
                        Domain
                      </th>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "6px 8px",
                          width: "22%"
                        }}
                      >
                        Workflow
                      </th>
                      <th
                        style={{
                          textAlign: "left",
                          padding: "6px 8px",
                          width: "10%"
                        }}
                      >
                        Risk
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentEvents.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{
                            padding: "8px 8px",
                            color: "#6b7280",
                            fontSize: 11
                          }}
                        >
                          No events yet in this window. Once people start using
                          AI, sessions will show up here.
                        </td>
                      </tr>
                    )}
                    {recentEvents.map((evt, idx) => {
                      const risk = (evt.risk || "unknown").toLowerCase();
                      const isSelected = idx === selectedEventIndex;
                      const baseRowStyle = {
                        cursor: "pointer",
                        background: isSelected ? "#eff6ff" : "#ffffff"
                      };
                      const riskBadgeStyle = {
                        borderRadius: 999,
                        padding: "1px 7px",
                        fontSize: 10,
                        display: "inline-block"
                      };
                      let riskStyle = {};
                      if (risk === "high") {
                        riskStyle = {
                          ...riskBadgeStyle,
                          background: "#fef2f2",
                          color: "#b91c1c"
                        };
                      } else if (risk === "medium") {
                        riskStyle = {
                          ...riskBadgeStyle,
                          background: "#fffbeb",
                          color: "#92400e"
                        };
                      } else if (risk === "low") {
                        riskStyle = {
                          ...riskBadgeStyle,
                          background: "#ecfdf5",
                          color: "#15803d"
                        };
                      } else {
                        riskStyle = {
                          ...riskBadgeStyle,
                          background: "#eef2ff",
                          color: "#4338ca"
                        };
                      }

                      return (
                        <tr
                          key={`${evt.timestamp || ""}-${idx}`}
                          style={baseRowStyle}
                          onClick={() => setSelectedEventIndex(idx)}
                        >
                          <td style={{ padding: "5px 8px", color: "#4b5563" }}>
                            <div>{formatTime(evt.timestamp)}</div>
                            <div
                              style={{ fontSize: 10, color: "#9ca3af" }}
                            >
                              {formatDate(evt.timestamp)}
                            </div>
                          </td>
                          <td
                            style={{
                              padding: "5px 8px",
                              color: "#111827"
                            }}
                          >
                            {evt.tool || "Unknown"}
                          </td>
                          <td
                            style={{
                              padding: "5px 8px",
                              color: "#4b5563"
                            }}
                          >
                            {evt.domain || ""}
                          </td>
                          <td
                            style={{
                              padding: "5px 8px",
                              color: "#4b5563"
                            }}
                          >
                            {(evt.workflow || "Unlabeled").slice(0, 40)}
                          </td>
                          <td style={{ padding: "5px 8px" }}>
                            <span style={riskStyle}>{risk}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* detail pane */}
            <div
              style={{
                borderRadius: 14,
                border: "1px solid #e5e7eb",
                padding: "10px 11px",
                background: "#f9fafb",
                fontSize: 12,
                color: "#374151",
                minHeight: 140
              }}
            >
              {!selectedEvent && (
                <div style={{ color: "#6b7280" }}>
                  Select a session on the left to see what Avren actually
                  observed and why it looks like that risk level.
                </div>
              )}
              {selectedEvent && (
                <>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      marginBottom: 4
                    }}
                  >
                    {selectedEvent.tool || "Unknown AI tool"} ·{" "}
                    {(selectedEvent.workflow || "Unlabeled").slice(0, 60)}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "#6b7280",
                      marginBottom: 6
                    }}
                  >
                    {formatDate(selectedEvent.timestamp)} ·{" "}
                    {formatTime(selectedEvent.timestamp)} ·{" "}
                    {selectedEvent.domain || "unknown domain"}
                  </div>
                  <div style={{ fontSize: 11 }}>
                    {explainEvent(selectedEvent)}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div
          style={{
            fontSize: 11,
            color: "#6b7280",
            textAlign: "center",
            marginTop: 6
          }}
        >
          Avren tracks tool and domain only, never prompts or content. Use this
          dashboard to steer AI adoption, risk and playbooks without turning
          into surveillance.
        </div>
      </div>
    </div>
  );
}

// Risk exposure view, rendered when user switches to that tab
function ExposureView({
  orgId,
  teamId,
  days,
  loading,
  error,
  summary,
  events,
  teams,
  setDays,
  setSelectedTeamId,
  setView
}) {
  const totalEvents = summary?.totalEvents || 0;
  const shadowEvents = summary?.shadowEvents || 0;
  const riskCounts = summary?.riskCounts || {};
  const high = riskCounts.high || 0;
  const medium = riskCounts.medium || 0;
  const low = riskCounts.low || 0;
  const unknown = riskCounts.unknown || 0;

  const shadowRate =
    totalEvents > 0 ? Math.round((shadowEvents / totalEvents) * 100) : 0;

  const highEvents = events.filter((e) => (e.risk || "").toLowerCase() === "high");
  const shadowSessions = events.filter((e) => e.isShadow);
  const aiTldSessions = events.filter(
    (e) => (e.domain || "").toLowerCase().endsWith(".ai")
  );

  const lastSevenHigh = highEvents.slice(0, 5);
  const lastSevenShadow = shadowSessions.slice(0, 5);

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top left, #fee2e2 0, #fef2f2 40%, #f9fafb 100%)",
        padding: "24px 16px",
        display: "flex",
        justifyContent: "center"
      }}
    >
      <div style={{ width: "100%", maxWidth: 1120 }}>
        <div
          style={{
            background: "#ffffff",
            borderRadius: 20,
            padding: "14px 18px",
            marginBottom: 16,
            boxShadow: "0 14px 40px rgba(127,29,29,0.20)",
            border: "1px solid #fee2e2",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16
          }}
        >
          <div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "#b91c1c",
                marginBottom: 2
              }}
            >
              Avren risk and exposure view
            </div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>
              High level look at where AI usage might touch sensitive data,
              shadow tools or unknown vendors.
            </div>
          </div>
          <div style={{ fontSize: 12, display: "flex", gap: 12 }}>
            <div>
              <strong>Org</strong>{" "}
              <span style={{ color: "#4b5563" }}>{orgId}</span>
            </div>
            <div>
              <strong>Team</strong>{" "}
              <select
                value={teamId}
                onChange={(e) =>
                  setSelectedTeamId(e.target.value || "default")
                }
                style={{
                  borderRadius: 999,
                  border: "1px solid #fecaca",
                  padding: "4px 12px",
                  fontSize: 12,
                  background: "#fff7ed"
                }}
              >
                {teams.length === 0 && (
                  <option value="default">default</option>
                )}
                {teams.map((t) => (
                  <option key={t.teamId} value={t.teamId}>
                    {t.teamId}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span style={{ color: "#6b7280", marginRight: 6 }}>Window</span>
              <select
                value={String(days)}
                onChange={(e) => setDays(parseInt(e.target.value || "7", 10))}
                style={{
                  borderRadius: 999,
                  border: "1px solid #fecaca",
                  padding: "4px 8px",
                  fontSize: 12,
                  background: "#fff7ed"
                }}
              >
                <option value="7">Last 7 days</option>
                <option value="14">Last 14 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setView("overview")}
                style={{
                  borderRadius: 999,
                  border: "1px solid #fecaca",
                  padding: "4px 10px",
                  fontSize: 11,
                  background: "#ffffff",
                  cursor: "pointer"
                }}
              >
                Back to overview
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              marginBottom: 12,
              padding: "8px 10px",
              borderRadius: 10,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              fontSize: 12,
              color: "#b91c1c"
            }}
          >
            Failed to load data from backend: {error}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.8fr 1.4fr",
            gap: 14,
            marginBottom: 16
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              border: "1px solid #fee2e2",
              boxShadow: "0 10px 26px rgba(127,29,29,0.12)"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 6,
                color: "#b91c1c"
              }}
            >
              Risk snapshot for this team
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4,minmax(0,1fr))",
                gap: 10,
                fontSize: 11
              }}
            >
              <div
                style={{
                  borderRadius: 14,
                  border: "1px solid #fee2e2",
                  background: "#fef2f2",
                  padding: "8px 10px"
                }}
              >
                <div style={{ color: "#b91c1c" }}>High risk sessions</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "#b91c1c"
                  }}
                >
                  {high}
                </div>
                <div style={{ color: "#7f1d1d", marginTop: 2 }}>
                  These usually touch structured or sensitive work.
                </div>
              </div>
              <div
                style={{
                  borderRadius: 14,
                  border: "1px solid #fed7aa",
                  background: "#fffbeb",
                  padding: "8px 10px"
                }}
              >
                <div style={{ color: "#92400e" }}>Medium risk</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "#92400e"
                  }}
                >
                  {medium}
                </div>
                <div style={{ color: "#92400e", marginTop: 2 }}>
                  Real work going through AI but not clearly sensitive.
                </div>
              </div>
              <div
                style={{
                  borderRadius: 14,
                  border: "1px solid #fee2e2",
                  background: "#fff7ed",
                  padding: "8px 10px"
                }}
              >
                <div style={{ color: "#b45309" }}>Shadow AI rate</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "#b45309"
                  }}
                >
                  {shadowRate}%
                </div>
                <div style={{ color: "#92400e", marginTop: 2 }}>
                  Usage in tools Avren does not recognize yet.
                </div>
              </div>
              <div
                style={{
                  borderRadius: 14,
                  border: "1px solid #fecaca",
                  background: "#fef2f2",
                  padding: "8px 10px"
                }}
              >
                <div style={{ color: "#b91c1c" }}>.ai domains</div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "#b91c1c"
                  }}
                >
                  {aiTldSessions.length}
                </div>
                <div style={{ color: "#7f1d1d", marginTop: 2 }}>
                  Sessions hitting AI first vendors by top level domain.
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              border: "1px solid #fee2e2",
              boxShadow: "0 10px 26px rgba(127,29,29,0.12)",
              fontSize: 12,
              color: "#4b5563"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 4,
                color: "#b91c1c"
              }}
            >
              What this risk snapshot actually means
            </div>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 11
              }}
            >
              <li style={{ marginBottom: 4 }}>
                High and medium risk counts reflect the shape of work going into
                AI tools, not confirmed incidents. They help you decide where to
                pay attention first.
              </li>
              <li style={{ marginBottom: 4 }}>
                Shadow AI tells you how much usage is leaving the tools you have
                officially talked about. A high shadow rate is usually a
                training or guidance problem, not a blame problem.
              </li>
              <li style={{ marginBottom: 4 }}>
                Unknown and .ai domains highlight vendors that probably never
                went through a buying or security review.
              </li>
              <li>
                Use this view to decide where a one page guardrail or quick
                training session would remove most of the risk for this team.
              </li>
            </ul>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.6fr 1.4fr",
            gap: 14
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              border: "1px solid #fee2e2",
              boxShadow: "0 8px 20px rgba(127,29,29,0.10)"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 4,
                color: "#b91c1c"
              }}
            >
              Recent high risk sessions
            </div>
            <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 6 }}>
              These are the last few sessions that Avren tagged as high risk
              based on workflow and signals.
            </div>

            <div
              style={{
                borderRadius: 14,
                border: "1px solid #fee2e2",
                overflow: "hidden",
                maxHeight: 260
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#fef2f2",
                      borderBottom: "1px solid #fee2e2"
                    }}
                  >
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "18%"
                      }}
                    >
                      Time
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "24%"
                      }}
                    >
                      Tool
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "30%"
                      }}
                    >
                      Domain
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "28%"
                      }}
                    >
                      Workflow
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lastSevenHigh.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        style={{
                          padding: "8px 8px",
                          color: "#6b7280"
                        }}
                      >
                        No high risk sessions yet in this window.
                      </td>
                    </tr>
                  )}
                  {lastSevenHigh.map((evt, idx) => (
                    <tr key={`${evt.timestamp || ""}-high-${idx}`}>
                      <td
                        style={{
                          padding: "5px 8px",
                          color: "#4b5563"
                        }}
                      >
                        <div>{formatTime(evt.timestamp)}</div>
                        <div
                          style={{ fontSize: 10, color: "#9ca3af" }}
                        >
                          {formatDate(evt.timestamp)}
                        </div>
                      </td>
                      <td
                        style={{
                          padding: "5px 8px",
                          color: "#111827"
                        }}
                      >
                        {evt.tool || "Unknown"}
                      </td>
                      <td
                        style={{
                          padding: "5px 8px",
                          color: "#4b5563"
                        }}
                      >
                        {evt.domain || ""}
                      </td>
                      <td
                        style={{
                          padding: "5px 8px",
                          color: "#4b5563"
                        }}
                      >
                        {(evt.workflow || "Unlabeled").slice(0, 40)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              borderRadius: 20,
              padding: "14px 16px",
              border: "1px solid #fee2e2",
              boxShadow: "0 8px 20px rgba(127,29,29,0.10)",
              fontSize: 11,
              color: "#4b5563"
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: 4,
                color: "#b91c1c"
              }}
            >
              Shadow and unknown tools
            </div>
            <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 6 }}>
              Quick peek at sessions that landed in tools Avren does not
              recognize yet.
            </div>

            <div
              style={{
                borderRadius: 14,
                border: "1px solid #fee2e2",
                overflow: "hidden",
                maxHeight: 220,
                marginBottom: 8
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#fff7ed",
                      borderBottom: "1px solid #fee2e2"
                    }}
                  >
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "45%"
                      }}
                    >
                      Domain
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "25%"
                      }}
                    >
                      Events
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        padding: "6px 8px",
                        width: "30%"
                      }}
                    >
                      Notes
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const map = new Map();
                    shadowSessions.forEach((e) => {
                      const d = e.domain || "unknown domain";
                      map.set(d, (map.get(d) || 0) + 1);
                    });
                    const list = Array.from(map.entries()).sort(
                      (a, b) => b[1] - a[1]
                    );
                    if (!list.length) {
                      return (
                        <tr>
                          <td
                            colSpan={3}
                            style={{
                              padding: "8px 8px",
                              color: "#6b7280"
                            }}
                          >
                            No shadow AI sessions yet in this window.
                          </td>
                        </tr>
                      );
                    }
                    return list.slice(0, 6).map(([domain, count]) => (
                      <tr key={domain}>
                        <td
                          style={{
                            padding: "5px 8px",
                            color: "#111827"
                          }}
                        >
                          {domain}
                        </td>
                        <td
                          style={{
                            padding: "5px 8px",
                            color: "#4b5563"
                          }}
                        >
                          {count}
                        </td>
                        <td
                          style={{
                            padding: "5px 8px",
                            color: "#92400e"
                          }}
                        >
                          Likely unapproved or not documented.
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>

            <div>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>
                Suggested next moves
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18
                }}
              >
                <li style={{ marginBottom: 3 }}>
                  Bless one or two primary AI tools and point people there
                  explicitly.
                </li>
                <li style={{ marginBottom: 3 }}>
                  Write a one page note on what should never be pasted into AI
                  tools for this team.
                </li>
                <li>
                  Use the shadow domains above as a short list to review with
                  security or legal before usage grows.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TopToolsTable({ summary }) {
  const events = Array.isArray(summary?.rawEvents) ? summary.rawEvents : [];
  const totalEvents = summary?.totalEvents || 0;

  if (!events.length || !totalEvents) {
    return (
      <div
        style={{
          fontSize: 11,
          color: "#6b7280",
          marginTop: 6
        }}
      >
        No events yet. Once this team uses AI you will see tools ranked here.
      </div>
    );
  }

  const counts = new Map();
  events.forEach((e) => {
    const key = e.tool || "Unknown AI tool";
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div
      style={{
        borderRadius: 14,
        border: "1px solid #e5e7eb",
        overflow: "hidden"
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 11
        }}
      >
        <thead>
          <tr
            style={{
              background: "#f9fafb",
              borderBottom: "1px solid #e5e7eb"
            }}
          >
            <th
              style={{
                textAlign: "left",
                padding: "6px 8px",
                width: "44%"
              }}
            >
              Tool
            </th>
            <th
              style={{
                textAlign: "left",
                padding: "6px 8px",
                width: "22%"
              }}
            >
              Events
            </th>
            <th
              style={{
                textAlign: "left",
                padding: "6px 8px",
                width: "34%"
              }}
            >
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, 6).map(([tool, count]) => {
            const pct =
              totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0;
            return (
              <tr key={tool}>
                <td
                  style={{
                    padding: "6px 8px",
                    color: "#111827"
                  }}
                >
                  {tool}
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    color: "#4b5563"
                  }}
                >
                  {count}
                </td>
                <td
                  style={{
                    padding: "6px 8px",
                    color: "#4b5563"
                  }}
                >
                  {pct}% of events
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Recommendations({ summary }) {
  const totalEvents = summary?.totalEvents || 0;
  const shadowEvents = summary?.shadowEvents || 0;
  const saturation = summary?.saturationScore || 0;
  const riskCounts = summary?.riskCounts || {};
  const events = Array.isArray(summary?.rawEvents) ? summary.rawEvents : [];

  const recs = [];

  if (!totalEvents) {
    recs.push(
      "Pick one recurring workflow (for example ticket summarization or follow up emails) and ask the team to route it through AI every time next week."
    );
    recs.push(
      "Once someone finds a prompt that works, capture it in a small shared doc so others can copy it instead of starting from scratch."
    );
  } else {
    if (saturation < 30) {
      recs.push(
        "AI usage is still light. Choose one or two workflows where AI clearly saves time and make those the default path."
      );
    } else if (saturation < 70) {
      recs.push(
        "AI is in regular use. Focus on standardizing prompts so people are not reinventing them each time."
      );
    } else {
      recs.push(
        "AI is heavily used. Define what data should never leave core systems and make that explicit in a short guidance doc."
      );
    }

    const shadowRate =
      totalEvents > 0 ? Math.round((shadowEvents / totalEvents) * 100) : 0;
    if (shadowRate > 25) {
      recs.push(
        "A large fraction of events come from tools you do not recognize. Decide which tools you want to bless and nudge people toward those."
      );
    }

    const high = riskCounts.high || 0;
    const med = riskCounts.medium || 0;
    if (high + med > 0) {
      recs.push(
        "There are several sessions tagged medium or high risk. Look at which workflows those belong to and confirm they match data handling expectations."
      );
    }

    const wfMap = new Map();
    events.forEach((e) => {
      const wf = (e.workflow || "").trim() || "Unlabeled";
      wfMap.set(wf, (wfMap.get(wf) || 0) + 1);
    });
    const topWf = Array.from(wfMap.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topWf && topWf[0] !== "Unlabeled") {
      recs.push(
        `Most AI usage clusters around "${topWf[0]}". Treat that as your design partner workflow and make it extremely smooth.`
      );
    }

    if (!recs.length) {
      recs.push(
        "Keep doubling down on the workflows where AI saves the most time and make those the default path for the team."
      );
    }
  }

  return (
    <ul
      style={{
        margin: 0,
        paddingLeft: 18,
        fontSize: 11,
        color: "#4b5563"
      }}
    >
      {recs.map((r, idx) => (
        <li key={idx} style={{ marginBottom: 4 }}>
          {r}
        </li>
      ))}
    </ul>
  );
}
