import "./globals.css";
import Link from "next/link";

export const metadata = {
  title: "Avren dashboard",
  description: "Local Avren preview dashboard"
};

const ORG_ID = "local-dev";
const TEAM_ID = "default";

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          background:
            "radial-gradient(circle at top left, #e0ecff 0, #f9fafb 45%, #f3f4f6 100%)",
          minHeight: "100vh",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
        }}
      >
        <div
          style={{
            padding: "14px 20px 4px 20px",
            borderBottom: "1px solid #e5e7eb",
            background: "rgba(255,255,255,0.9)",
            backdropFilter: "blur(10px)",
            position: "sticky",
            top: 0,
            zIndex: 20
          }}
        >
          <div
            style={{
              maxWidth: 1120,
              margin: "0 auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 30,
                  height: 30,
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
                    fontSize: 15,
                    fontWeight: 600,
                    letterSpacing: "-0.01em"
                  }}
                >
                  Avren
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "#6b7280"
                  }}
                >
                  Local preview for your browser extension
                </div>
              </div>
            </div>

            <nav
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 12
              }}
            >
              <Link
                href={`/dashboard?orgId=${ORG_ID}&teamId=${TEAM_ID}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid #e5e7eb",
                  textDecoration: "none",
                  color: "#111827",
                  background: "#ffffff"
                }}
              >
                Overview
              </Link>
              <Link
                href={`/dashboard?orgId=${ORG_ID}&teamId=${TEAM_ID}&view=exposure`}
                style={{
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid #fee2e2",
                  textDecoration: "none",
                  color: "#b91c1c",
                  background: "#fef2f2"
                }}
              >
                Risk and exposure
              </Link>
            </nav>
          </div>
        </div>

        {children}
      </body>
    </html>
  );
}
