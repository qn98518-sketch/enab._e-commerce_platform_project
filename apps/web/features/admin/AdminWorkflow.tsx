"use client";
import { useRef, useState, type FormEvent } from "react";
import { adminRequest } from "./api";
import styles from "./admin.module.css";
import { adminInstant } from "./presentation";
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: [string, string][];
  min?: number;
  max?: number;
};
type Command = {
  label: string;
  path: string;
  prefix: "b2b" | "community" | "academy" | "admin";
  fixed: Record<string, unknown>;
  fields: Field[];
};
const reason: Field = { key: "reason", label: "Lý do xử lý", type: "textarea" };
export default function AdminWorkflow({
  screen,
  row,
  permissions,
  done,
  busyChanged,
}: {
  screen: string;
  row: Record<string, unknown>;
  permissions: string[];
  done: () => void;
  busyChanged: (busy: boolean) => void;
}) {
  const [choice, setChoice] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef({ input: "", key: "" });
  const id = String(row.id),
    revision = Number(row.revision ?? 0),
    status = String(row.status),
    commands: Command[] = [];
  const add = (
    label: string,
    prefix: Command["prefix"],
    path: string,
    fixed: Record<string, unknown>,
    fields: Field[] = [reason],
  ) => commands.push({ label, prefix, path, fixed, fields });
  if (permissions.includes("admin.catalog.manage")) {
    if (screen === "reviews")
      for (const [action, label] of status === "public"
        ? [["hide", "Ẩn đánh giá vi phạm"]]
        : status === "hidden"
          ? [["restore", "Khôi phục đánh giá"]]
          : [])
        add(label, "admin", "/catalog/reviews/" + id + "/state", {
          action,
          revision,
        });
    if (screen === "products" && ["live", "stopped"].includes(status))
      add(
        status === "live"
          ? "Tạm dừng bán sản phẩm"
          : "Khôi phục sản phẩm đủ điều kiện",
        "admin",
        "/catalog/products/" + id + "/state",
        { action: status === "live" ? "lock" : "activate", revision },
      );
    if (screen === "variants")
      add(
        status === "true" ? "Tạm khóa SKU" : "Kích hoạt SKU đủ điều kiện",
        "admin",
        "/catalog/skus/" + id + "/state",
        {
          action: status === "true" ? "lock" : "activate",
          expectedActive: status === "true",
        },
      );
    if (screen === "taxonomy")
      add(
        status === "true" ? "Tắt danh mục" : "Kích hoạt danh mục",
        "admin",
        "/catalog/categories/" + id + "/state",
        { action: status === "true" ? "lock" : "activate", revision },
      );
    if (screen === "inventory")
      add(
        "Điều chỉnh tồn với kiểm tra lượng đã giữ",
        "admin",
        "/catalog/skus/" + id + "/stock",
        { expectedStock: Number(row.stock), expectedHeld: Number(row.held) },
        [
          {
            key: "stock",
            label: "Tồn thực mới",
            type: "number",
            min: 0,
            max: 1000000,
          },
          reason,
        ],
      );
  }
  if (screen === "b2b-policy" && permissions.includes("admin.b2b.manage")) {
    const next: Record<string, string[]> = {
      draft: ["submit"],
      needs_info: ["submit"],
      submitted: ["approve", "supplement", "reject"],
      approved: ["publish"],
      active: ["hide"],
      hidden: ["submit"],
    };
    for (const action of next[status] ?? [])
      add(
        (
          {
            submit: "Gửi duyệt",
            approve: "Duyệt chính sách",
            supplement: "Yêu cầu bổ sung",
            reject: "Từ chối",
            publish: "Kích hoạt chính sách đã duyệt",
            hide: "Ẩn chính sách",
          } as Record<string, string>
        )[action],
        "b2b",
        "/policies/" + id + "/transition",
        { action, revision },
      );
  }
  if (
    screen === "b2b-app" &&
    permissions.includes("admin.b2b.manage") &&
    ["submitted", "needs_info"].includes(status)
  )
    add(
      "Đánh giá một Gate",
      "b2b",
      "/assessments/" + id + "/gates",
      { revision },
      [
        {
          key: "gate",
          label: "Gate",
          options: [
            ["performance", "Hiệu suất / chứng cứ tương đương"],
            ["identity", "Định danh, tư cách, tài khoản nhận tiền"],
            ["capacity", "Năng lực theo SKU / capability"],
            ["commitment", "Cam kết có chữ ký đã kiểm tra"],
          ],
        },
        {
          key: "result",
          label: "Kết quả",
          options: [
            ["pass", "Pass"],
            ["fail", "Fail"],
            ["needs_info", "Cần bổ sung"],
          ],
        },
        {
          key: "evidence",
          label: "Minh chứng và kết quả đối chiếu",
          type: "textarea",
        },
      ],
    );
  if (
    screen === "b2b-app" &&
    status === "submitted" &&
    ["performance", "identity", "capacity", "commitment"].every(
      (k) =>
        (row.gates as Record<string, { result?: string }> | undefined)?.[k]
          ?.result === "pass",
    ) &&
    permissions.includes("admin.b2b.manage")
  )
    add(
      "Cấp Pilot khi đủ 4 Gate và có policy active",
      "b2b",
      "/grants",
      { assessmentId: id },
      [
        { key: "policyId", label: "Mã chính sách đã được duyệt và kích hoạt" },
        { key: "expiresAt", label: "Hết hiệu lực", type: "datetime-local" },
        reason,
      ],
    );
  if (screen === "b2b-grants" && permissions.includes("admin.b2b.manage")) {
    for (const [action, label] of status === "suspended" || status === "revoked"
      ? [["restore", "Khôi phục Pilot khi đủ điều kiện"]]
      : [
          ["suspend", "Tạm dừng đúng capability"],
          ["revoke", "Thu hồi đúng capability"],
        ])
      add(label, "b2b", "/grants/" + id + "/transition", { action, revision });
  }
  if (screen === "b2b-offers" && permissions.includes("admin.b2b.manage"))
    for (const [action, label] of status === "submitted"
      ? [
          ["approve", "Duyệt Offer"],
          ["supplement", "Yêu cầu bổ sung"],
          ["reject", "Từ chối"],
        ]
      : status === "approved"
        ? [["hide", "Ẩn Offer"]]
        : [])
      add(label, "b2b", "/offers/" + id + "/transition", { action, revision });
  const records = [
    "posts",
    "comments",
    "groups",
    "topics",
    "mentors",
    "partners",
    "mentor-requests",
    "reports",
    "moderation-appeals",
  ];
  if (
    records.includes(screen) &&
    permissions.includes("admin.community.manage")
  ) {
    const cases = ["mentor-requests", "reports", "moderation-appeals"].includes(
      screen,
    );
    const options = cases
      ? status === "submitted"
        ? [
            ["assign", "Tiếp nhận xử lý"],
            ["reject", "Từ chối"],
          ]
        : status === "assigned"
          ? [
              ["resolve", "Hoàn tất xử lý"],
              ["reject", "Từ chối"],
            ]
          : []
      : status === "submitted"
        ? [
            ["approve", "Duyệt nội dung"],
            ["reject", "Từ chối"],
          ]
        : ["published", "approved"].includes(status)
          ? [["hide", "Ẩn nội dung"]]
          : status === "hidden"
            ? [["restore", "Khôi phục"]]
            : [];
    for (const [action, label] of options)
      add(label, "community", "/records/" + id + "/moderate", {
        action,
        revision,
      });
  }
  if (
    screen === "reports" &&
    permissions.includes("admin.community.manage") &&
    row.target_account_id &&
    ["assigned", "resolved"].includes(status)
  )
    add(
      "Tạo hạn chế theo phạm vi của báo cáo",
      "community",
      "/sanctions",
      { accountId: row.target_account_id, caseId: id },
      [
        {
          key: "scope",
          label: "Phạm vi",
          options: [
            ["post", "Đăng bài"],
            ["comment", "Bình luận"],
            ["live", "Livestream"],
            ["donate", "Donate"],
            ["bid", "Đấu giá"],
          ],
        },
        { key: "expiresAt", label: "Hết hạn", type: "datetime-local" },
        reason,
      ],
    );
  if (screen === "tags" && permissions.includes("admin.community.manage"))
    for (const [decision, label] of status === "approved"
      ? [["revoke", "Thu hồi tag"]]
      : ["submitted", "needs_info"].includes(status)
        ? [
            ["approve", "Duyệt tag"],
            ["needs_info", "Yêu cầu bổ sung"],
            ["reject", "Từ chối"],
          ]
        : [])
      add(
        label,
        "community",
        "/tags/" + id + "/decision",
        { decision, revision },
        [
          ...(decision === "approve"
            ? [
                {
                  key: "validUntil",
                  label: "Hiệu lực tag đến (không vượt đồng thuận)",
                  type: "datetime-local",
                },
              ]
            : []),
          {
            key: "evidenceChecked",
            label: "Đã đối chiếu minh chứng và đúng chủ thể",
            type: "checkbox",
          },
          reason,
        ],
      );
  if (
    screen === "community-sanctions" &&
    permissions.includes("admin.community.manage") &&
    status === "active"
  )
    add(
      "Thu hồi đúng hạn chế này",
      "community",
      "/sanctions/" + id + "/revoke",
      {},
    );
  if (
    ["lives", "live-monitor"].includes(screen) &&
    permissions.includes("admin.community.manage")
  )
    for (const [action, label] of status === "submitted"
      ? [
          ["approve", "Duyệt lịch live"],
          ["reject", "Từ chối"],
        ]
      : status === "live"
        ? [
            ["hide", "Tạm dừng live"],
            ["resolve", "Kết thúc"],
          ]
        : status === "paused"
          ? [
              ["reject", "Hủy phiên"],
              ["resolve", "Kết thúc"],
            ]
          : [])
      add(label, "community", "/lives/" + id + "/decision", {
        action,
        revision,
      });
  if (permissions.includes("admin.academy.manage")) {
    if (screen === "submissions" && status === "submitted")
      add(
        "Chấm bài nộp",
        "academy",
        "/submissions/" + id + "/grade",
        { revision },
        [
          {
            key: "score",
            label: "Điểm (0–100)",
            type: "number",
            min: 0,
            max: 100,
          },
          {
            key: "feedback",
            label: "Nhận xét và căn cứ chấm",
            type: "textarea",
          },
        ],
      );
    if (
      screen === "learners" ||
      (screen === "certificate-eligibility" && status === "eligible")
    )
      add(
        "Cấp chứng nhận khi đủ điều kiện",
        "academy",
        "/enrollments/" + id + "/certificate",
        {},
      );
    if (screen === "certificates" && status === "issued")
      add(
        "Thu hồi chứng nhận",
        "academy",
        "/certificates/" + id + "/revoke",
        {},
      );
    if (["event-regs", "workshop-waitlist"].includes(screen))
      for (const [action, label] of status === "waitlisted"
        ? [
            ["confirm", "Xác nhận chỗ"],
            ["cancel", "Hủy đăng ký"],
          ]
        : status === "confirmed"
          ? [
              ["attend", "Điểm danh trong giờ sự kiện"],
              ["cancel", "Hủy đăng ký"],
            ]
          : [])
        add(label, "academy", "/registrations/" + id + "/transition", {
          action,
        });
    if (screen === "academy-feedback")
      for (const [action, label] of status === "hidden"
        ? [["restore", "Khôi phục phản hồi"]]
        : [
            ["respond", "Trả lời phản hồi"],
            ["hide", "Ẩn phản hồi vi phạm"],
          ])
        add(label, "academy", "/feedback/" + id + "/transition", { action }, [
          {
            key: "response",
            label: "Phản hồi / lý do quyết định",
            type: "textarea",
          },
        ]);
  }
  if (
    screen === "role-assignments" &&
    permissions.includes("system.grant") &&
    status !== "revoked"
  )
    add("Thu hồi vai trò này", "admin", "/role-grants/" + id + "/revoke", {});
  if (!commands.length) return null;
  const cmd = commands[Number(choice)];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cmd || busy) return;
    setBusy(true);
    busyChanged(true);
    setError("");
    const f = new FormData(e.currentTarget),
      body = { ...cmd.fixed };
    for (const field of cmd.fields) {
      const v = String(f.get(field.key) ?? "").trim();
      body[field.key] =
        field.type === "number"
          ? Number(v)
          : field.type === "checkbox"
            ? f.has(field.key)
            : field.type === "datetime-local"
              ? adminInstant(v)
              : v;
    }
    const signature = JSON.stringify({
      prefix: cmd.prefix,
      path: cmd.path,
      body,
    });
    if (signature !== request.current.input)
      request.current = { input: signature, key: crypto.randomUUID() };
    try {
      await adminRequest(
        cmd.path,
        {
          method: "POST",
          body: JSON.stringify({ ...body, requestKey: request.current.key }),
        },
        cmd.prefix,
      );
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      busyChanged(false);
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className={styles.command}>
      <h3>Xử lý nghiệp vụ</h3>
      <label className={styles.field}>
        Thao tác
        <select
          required
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value);
            setError("");
          }}
        >
          <option value="">Chọn thao tác</option>
          {commands.map((c, i) => (
            <option key={i} value={i}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {choice !== "" &&
        cmd &&
        cmd.fields.map((f) =>
          f.type === "checkbox" ? (
            <label className={styles.checkbox} key={f.key}>
              <input type="checkbox" required name={f.key} />
              {f.label}
            </label>
          ) : (
            <label key={f.key} className={styles.field}>
              {f.label}
              {f.type === "datetime-local" ? " (giờ Việt Nam)" : ""}
              {f.options ? (
                <select required name={f.key}>
                  <option value="">Chọn…</option>
                  {f.options.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  name={f.key}
                  required
                  minLength={10}
                  maxLength={4000}
                />
              ) : (
                <input
                  name={f.key}
                  type={f.type ?? "text"}
                  required
                  min={f.min}
                  max={f.max}
                />
              )}
            </label>
          ),
        )}
      {error && (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      )}
      <button className="cta" disabled={choice === "" || busy}>
        {busy ? "Đang xử lý…" : "Xác nhận thao tác"}
      </button>
    </form>
  );
}
