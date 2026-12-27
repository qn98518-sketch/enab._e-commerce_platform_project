"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminList } from "@enab/shared/admin";
import { adminRequest } from "./api";
import styles from "./admin.module.css";
type Attribute = {
  key: string;
  label: string;
  required: boolean;
  localId: string;
};
export default function CategoryForm({
  row,
  done,
  busyChanged,
}: {
  row?: Record<string, unknown>;
  done: () => void;
  busyChanged?: (value: boolean) => void;
}) {
  const rules = (row?.rules ?? {}) as {
    revision?: number;
    origin_evidence_required?: boolean;
    attributes?: Omit<Attribute, "localId">[];
  };
  const [attributes, setAttributes] = useState<Attribute[]>(
      (rules.attributes ?? []).map((a) => ({
        ...a,
        localId: crypto.randomUUID(),
      })),
    ),
    [parents, setParents] = useState<Record<string, unknown>[]>([]),
    [parent, setParent] = useState(String(row?.parent_id ?? "")),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef({ input: "", key: "" });
  useEffect(() => {
    const ac = new AbortController();
    const timer = setTimeout(
      () =>
        void adminRequest<AdminList>(
          "/tables/taxonomy?" + new URLSearchParams({ size: "100", q: query }),
          { signal: ac.signal },
        )
          .then((v) => {
            if (!ac.signal.aborted) setParents(v.items);
          })
          .catch((e) => {
            if (!ac.signal.aborted) setError(e.message);
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [query]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    busyChanged?.(true);
    setError("");
    const f = new FormData(e.currentTarget),
      input = {
        name: String(f.get("name")).trim(),
        parentId: parent || null,
        originEvidenceRequired: f.has("originEvidenceRequired"),
        attributes: attributes.map(({ localId, ...a }) => a),
        reason: String(f.get("reason")).trim(),
        ...(row
          ? { revision: Number(row.revision ?? rules.revision ?? 0) }
          : {}),
      };
    const signature = JSON.stringify(input);
    if (request.current.input !== signature)
      request.current = { input: signature, key: crypto.randomUUID() };
    try {
      await adminRequest("/catalog/categories" + (row ? "/" + row.id : ""), {
        method: row ? "PATCH" : "POST",
        body: JSON.stringify({ ...input, requestKey: request.current.key }),
      });
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      busyChanged?.(false);
    }
  }
  function change(
    index: number,
    key: keyof Omit<Attribute, "localId">,
    value: string | boolean,
  ) {
    setAttributes((old) =>
      old.map((a, i) => (i === index ? { ...a, [key]: value } : a)),
    );
  }
  return (
    <form className={styles.command} onSubmit={(e) => void submit(e)}>
      <h3>{row ? "Chỉnh sửa danh mục và thuộc tính" : "Tạo danh mục mới"}</h3>
      <p className={styles.muted}>
        Danh mục mới được lưu ở trạng thái tắt. Quy tắc có phiên bản; sản phẩm
        và đơn cũ giữ lịch sử đã ghi nhận.
      </p>
      <label className={styles.field}>
        Tên danh mục
        <input
          required
          maxLength={100}
          name="name"
          defaultValue={String(row?.name ?? "")}
        />
      </label>
      <label className={styles.field}>
        Tìm danh mục cha
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nhập tên hoặc mã để tìm"
        />
      </label>
      <label className={styles.field}>
        Danh mục cha
        <select value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">Danh mục gốc</option>
          {parent && !parents.some((p) => p.id === parent) && (
            <option value={parent}>Danh mục đang chọn · {parent}</option>
          )}
          {parents
            .filter((p) => p.id !== row?.id)
            .map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {String(p.name)}
              </option>
            ))}
        </select>
      </label>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          name="originEvidenceRequired"
          defaultChecked={rules.origin_evidence_required === true}
        />
        Yêu cầu minh chứng nguồn gốc khi gửi duyệt sản phẩm
      </label>
      <fieldset className={styles.attributeList}>
        <legend>Thuộc tính sản phẩm</legend>
        {attributes.map((a, i) => (
          <div key={a.localId} className={styles.attributeRow}>
            <label className={styles.field}>
              Mã thuộc tính {i + 1}
              <input
                required
                pattern="[a-z][a-z0-9_]{0,49}"
                value={a.key}
                onChange={(e) => change(i, "key", e.target.value)}
                placeholder="chat_lieu"
              />
            </label>
            <label className={styles.field}>
              Tên hiển thị {i + 1}
              <input
                required
                value={a.label}
                maxLength={100}
                onChange={(e) => change(i, "label", e.target.value)}
              />
            </label>
            <label className={styles.checkbox}>
              <input
                type="checkbox"
                checked={a.required}
                onChange={(e) => change(i, "required", e.target.checked)}
              />
              Bắt buộc
            </label>
            <button
              type="button"
              onClick={() =>
                setAttributes((old) =>
                  old.filter((x) => x.localId !== a.localId),
                )
              }
              aria-label={"Xóa thuộc tính " + (i + 1)}
            >
              Xóa
            </button>
          </div>
        ))}
        <button
          type="button"
          disabled={attributes.length >= 50}
          onClick={() =>
            setAttributes((old) => [
              ...old,
              {
                key: "",
                label: "",
                required: false,
                localId: crypto.randomUUID(),
              },
            ])
          }
        >
          Thêm thuộc tính
        </button>
      </fieldset>
      <label className={styles.field}>
        Lý do cập nhật
        <textarea required minLength={10} maxLength={1000} name="reason" />
      </label>
      {error && (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      )}
      <button disabled={busy} className="cta">
        {busy ? "Đang lưu…" : "Lưu danh mục"}
      </button>
    </form>
  );
}
