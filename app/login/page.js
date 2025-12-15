"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const DEFAULT_ORG_ID = "local-dev";
const DEFAULT_TEAM_ID = "default";

export default function LoginPage() {
  const router = useRouter();
  const [orgId, setOrgId] = useState(DEFAULT_ORG_ID);
  const [teamId, setTeamId] = useState(DEFAULT_TEAM_ID);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Optional sanity ping to backend, ignored if it fails
      const base =
        process.env.NEXT_PUBLIC_AVREN_BACKEND || "http://localhost:4000";
      await fetch(base + "/health", { method: "GET" }).catch(() => {});

      // For now we just go straight to the dashboard
      router.push("/dashboard");
    } catch (err) {
      console.error(err);
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top, #e0ecff 0, #f9fafb 45%, #e5e7eb 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px"
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "#ffffff",
          borderRadius: 20,
          boxShadow: "0 18px 45px rgba(15,23,42,0.12)",
          border: "1px solid #e5e7eb",
          padding: "20px 22px"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", marginBottom: 14 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              background:
                "conic-gradient(from 210deg, #22c55e, #16a34a, #22c55e)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 18,
              marginRight: 10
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
              Avren access
            </div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>
              Point this at your company and open the team dashboard.
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 10 }}>
            <label
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 500,
                color: "#4b5563",
                marginBottom: 4
              }}
            >
              Org ID
            </label>
            <input
              type="text"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              style={{
                width: "100%",
                fontSize: 13,
                padding: "7px 10px",
                borderRadius: 10,
                border: "1px solid #d1d5db",
                outline: "none"
              }}
            />
            <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 3 }}>
              For now you can leave this as <code>local-dev</code>.
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <label
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 500,
                color: "#4b5563",
                marginBottom: 4
              }}
            >
              Team ID
            </label>
            <input
              type="text"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              style={{
                width: "100%",
                fontSize: 13,
                padding: "7px 10px",
                borderRadius: 10,
                border: "1px solid #d1d5db",
                outline: "none"
              }}
            />
            <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 3 }}>
              Use <code>default</code> to match the sample data.
            </div>
          </div>

          {error && (
            <div
              style={{
                fontSize: 11,
                color: "#b91c1c",
                background: "#fef2f2",
                borderRadius: 8,
                border: "1px solid #fecaca",
                padding: "6px 8px",
                marginBottom: 10
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              marginTop: 4,
              padding: "8px 10px",
              borderRadius: 999,
              border: "none",
              fontSize: 13,
              fontWeight: 500,
              cursor: loading ? "default" : "pointer",
              background: loading ? "#9ca3af" : "#2563eb",
              color: "#ffffff"
            }}
          >
            {loading ? "Opening dashboard..." : "Open team dashboard"}
          </button>
        </form>

        <div
          style={{
            marginTop: 10,
            fontSize: 11,
            color: "#6b7280",
            textAlign: "center"
          }}
        >
          This preview does not store credentials. It just points your browser
          at the local Avren backend and opens the dashboard view.
        </div>
      </div>
    </div>
  );
}
