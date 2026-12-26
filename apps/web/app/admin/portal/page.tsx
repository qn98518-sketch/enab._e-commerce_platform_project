"use client";
import "./prototype.css";
import "./portal.css";
import { useState, useEffect } from "react";
import { request, type Workspace } from "./transport";
import Records from "./Records";

export default function Portal() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [screen, setScreen] = useState("dashboard"),
    [error, setError] = useState("");
  const [menu, setMenu] = useState(false),
    [expanded, setExpanded] = useState<string[]>(["identity"]);
  const [query, setQuery] = useState("");
  async function load() {
    try {
      setWorkspace(await request("workspace"));
      setError("");
    } catch (e) {
      setWorkspace(null);
      if (String(e) !== "Error: 401") setError(String(e));
    }
  }
  useEffect(() => {
    void load();
    const expire = () => setWorkspace(null);
    window.addEventListener("admin-expired", expire);
    const change = () => {
      setScreen(location.hash.slice(1) || "dashboard");
      setMenu(false);
      setQuery("");
    };
    change();
    window.addEventListener("hashchange", change);
    return () => {
      window.removeEventListener("admin-expired", expire);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  useEffect(() => {
    if (!workspace) {
      setMenu(false);
      return;
    }
    const search = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        location.hash = "guide";
      }
    };
    window.addEventListener("keydown", search);
    return () => window.removeEventListener("keydown", search);
  }, [workspace]);
  const go = (id: string) => {
    location.hash = id;
    setMenu(false);
  };
  const screens = workspace?.screens || [],
    current = screens.find((s) => s.id === screen);
  const groups = workspace?.groups || [];
  useEffect(() => {
    const group = current?.group;
    if (group)
      setExpanded((items) =>
        items.includes(group) ? items : [...items, group],
      );
  }, [current?.group]);
  const roleNames: Record<string, string> = {
    system: "System Administrator",
    verification: "Verification Officer",
    catalog: "Catalog Officer",
    b2b: "B2B Coordinator",
    operations: "Order Operations",
    finance: "Finance Officer",
    content: "Content Manager",
    support: "Customer Support",
    academy: "Academy Manager",
    moderator: "Community Moderator",
    impact: "Impact Officer",
  };
  const roleName = workspace ? roleNames[workspace.role] : "";
  const featured = [
    "seller-app",
    "product-review",
    "b2b-app",
    "orders",
    "reports",
    "tickets",
    "payments",
    "courses",
  ];
  const cards = [...screens]
    .sort(
      (a, b) =>
        Number(featured.includes(b.id)) - Number(featured.includes(a.id)),
    )
    .slice(0, 4);
  const tasks = screens
    .filter((s) => s.pending)
    .sort((a, b) => b.pending - a.pending);
  const link = (id: string) => {
    const s = screens.find((t) => t.id === id);
    return (
      s && (
        <button
          className={"side-link " + (id === screen ? "active" : "")}
          key={id}
          onClick={() => go(id)}
        >
          {s.title}
          {s.pending > 0 && <span className="small-count">{s.pending}</span>}
        </button>
      )
    );
  };
  return (
    <>
      <header id="header">
        {workspace && (
          <button
            className="hamburger icon-btn"
            aria-expanded={menu}
            aria-label="Mở menu"
            onClick={() => setMenu(!menu)}
          >
            ☰
          </button>
        )}
        <div className="brand">
          <img src="/admin-brand.png" alt="enab." />
          <i className="brand-divider" />
          <span className="brand-section">
            Admin
            <br />
            Portal
          </span>
        </div>
        {workspace && (
          <>
            <button className="global-search" onClick={() => go("guide")}>
              ⌕ <span className="text">Tìm màn hình, mã hồ sơ...</span>
              <span>Ctrl K</span>
            </button>
            <div className="header-right">
              <span hidden />
              <button
                className="head-button"
                onClick={() => document.body.classList.toggle("large")}
              >
                ♧ <span className="label">Trợ năng</span>
              </button>
              <button
                className="head-button"
                title="Thông báo"
                onClick={() => go(tasks[0]?.id || "dashboard")}
              >
                ♢ <span className="label">Thông báo</span>
                <span className="small-count">{tasks.length}</span>
              </button>
              <button
                className="account"
                title="Đăng xuất"

                onClick={async () => {
                  await request("logout", {}).catch(() => {});
                  go("dashboard");
                  setWorkspace(null);
                }}
              >
                <div className="avatar">AD</div>
                <div className="name">
                  <strong>{roleName}</strong>
                  <span>Đăng xuất ▾</span>
                </div>
              </button>
            </div>
          </>
        )}
      </header>
      {workspace && (
        <aside
          id="sidebar"
          className={"sidebar " + (menu ? "open" : "")}
          aria-label="Menu quản trị"
        >
          <div className="side-label">Không gian làm việc</div>
          <button
            className={"side-root " + (screen === "dashboard" ? "active" : "")}
            onClick={() => go("dashboard")}
          >
            <span className="nav-icon">⌂</span>Tổng quan
          </button>
          <div className="side-label">Quản lý nghiệp vụ</div>
          {groups.map((g) => (
            <div key={g.id}>
              <button
                className={
                  "side-root " + (current?.group === g.id ? "active" : "")
                }
                aria-expanded={expanded.includes(g.id)}
                onClick={() =>
                  setExpanded(
                    expanded.includes(g.id)
                      ? expanded.filter((x) => x !== g.id)
                      : [...expanded, g.id],
                  )
                }
              >
                <span className="nav-icon">{g.icon}</span>
                {g.label}
                <span className="arrow">
                  {expanded.includes(g.id) ? "⌃" : "⌄"}
                </span>
              </button>
              {expanded.includes(g.id) && (
                <div className="side-sub">
                  {screens
                    .filter((s) => s.group === g.id)
                    .map((s) => link(s.id))}
                </div>
              )}
            </div>
          ))}
          <div className="side-bottom">
            <button className="side-root" onClick={() => go("guide")}>
              ☷ Sơ đồ chức năng
            </button>
          </div>
        </aside>
      )}
      <main id="main" className={workspace ? undefined : "portal-login"}>
        {workspace && error && <p role="alert">{error}</p>}
        {!workspace ? (
          <form
            className="card card-pad"
            style={{ maxWidth: 480, margin: "60px auto" }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await request("login", {
                  key: new FormData(e.currentTarget).get("key"),
                });
                await load();
              } catch {
                setError("Không thể đăng nhập. Kiểm tra mã truy cập.");
              }
            }}
          >
            <img src="/admin-brand.png" width="110" alt="enab." />
            <h1>Đăng nhập quản trị</h1>
            <label className="field">
              Mã truy cập
              <input
                required
                name="key"
                type="password"
                autoComplete="current-password"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
                onChange={() => setError("")}
              />
            </label>
            {error && (
              <p id="login-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn">Đăng nhập</button>
          </form>
        ) : current ? (
          <Records
            group={groups.find((g) => g.id === current.group)?.label}
            screens={screens}
            key={current.id}
            screen={current}
            refresh={load}
          />
        ) : screen === "guide" ? (
          <section className="card card-pad">
            <h1>Sơ đồ chức năng</h1>
            <label className="field">
              Tìm màn hình
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {screens
              .filter((s) =>
                (s.title + s.id).toLowerCase().includes(query.toLowerCase()),
              )
              .map((s) => link(s.id))}
          </section>
        ) : screen !== "dashboard" ? (
          <p role="alert">Không có quyền truy cập.</p>
        ) : (
          <>
            <div className="page-head">
              <div>
                <h1>Tổng quan vận hành</h1>
                <p>
                  Theo dõi công việc, chất lượng dữ liệu và nghiệp vụ toàn hệ
                  sinh thái enab.
                </p>
              </div>
              <button className="btn secondary" onClick={() => go("guide")}>
                Sơ đồ chức năng
              </button>
            </div>
            <div className="hero-admin">
              <div>
                <h2>Chào mừng đến Admin Portal</h2>
                <p>{roleName} · Không gian nghiệp vụ được phân quyền</p>
              </div>
              <div className="hero-date">
                {new Date().toLocaleDateString("vi-VN")}
              </div>
            </div>
            <div className="grid g4">
              {cards.map((s) => (
                <button
                  className="card kpi"
                  style={{ textAlign: "left", color: "inherit" }}
                  key={s.id}
                  onClick={() => go(s.id)}
                >
                  <div className="kpi-mark">
                    {groups.find((g) => g.id === s.group)?.icon}
                  </div>
                  <div className="kpi-label">{s.title}</div>
                  <div className="kpi-value">
                    {s.pending} / {s.total}
                  </div>
                  <div className="kpi-sub">Cần xử lý / tổng hồ sơ</div>
                </button>
              ))}
            </div>
            <div className="dashboard-split section-gap">
              <section className="card">
                <div className="card-head">
                  <h2>Hàng đợi cần xử lý</h2>
                  <span className="small-count">
                    {tasks.reduce((n, s) => n + s.pending, 0)} mục
                  </span>
                </div>
                <div className="card-pad">
                  {tasks.length
                    ? tasks.map((t) => link(t.id))
                    : "Không có hồ sơ cần xử lý."}
                </div>
              </section>
              <section className="card">
                <div className="card-head">
                  <h2>Truy cập nhanh</h2>
                </div>
                {screens.slice(0, 6).map((s) => link(s.id))}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}
