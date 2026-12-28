const VI_DIACRITIC =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

const UNIT_MAP: Record<string, [string, string]> = {
  "sản phẩm": ["product", "products"],
  "gian hàng": ["store", "stores"],
  "bài học": ["lesson", "lessons"],
  "thành viên": ["member", "members"],
  "mã ưu đãi": ["offer", "offers"],
  "ưu đãi": ["offer", "offers"],
  "chương": ["chapter", "chapters"],
  "đơn hàng": ["order", "orders"],
  "đánh giá": ["review", "reviews"],
  "câu hỏi": ["question", "questions"],
  "bài viết": ["post", "posts"],
  "bình luận": ["comment", "comments"],
  "lượt thích": ["like", "likes"],
  "thông báo": ["notification", "notifications"],
  "kết quả": ["result", "results"],
  "bản ghi": ["record", "records"],
  "chỗ": ["seat", "seats"],
  "phiên bản": ["version", "versions"],
  "nội dung": ["item", "items"],
  "mục": ["item", "items"],
  "nhóm": ["group", "groups"],
  "khóa học": ["course", "courses"],
  "buổi học": ["session", "sessions"],
  "tài liệu": ["document", "documents"],
  "luồng": ["flow", "flows"],
  "lượt đặt": ["bid", "bids"],
  "thao tác thử": ["test action", "test actions"],
  "người theo dõi": ["follower", "followers"],
  "nhà cung cấp": ["supplier", "suppliers"],
  "việc đã thực hành": ["completed item", "completed items"],
};

function pluralize(countStr: string, unit: string): string {
  const pair = UNIT_MAP[unit.toLowerCase()];
  if (!pair) return `${countStr} ${unit}`;
  const n = Number(countStr.replace(/[.,]/g, ""));
  return `${countStr} ${n === 1 ? pair[0] : pair[1]}`;
}

function lookupNormalized(
  core: string,
  dict: ReadonlyMap<string, string>,
): string | undefined {
  const direct = dict.get(core);
  if (direct !== undefined) return direct;

  // Try without trailing colon or arrow or ellipsis
  const colonMatch = core.match(/^(.+?):$/);
  if (colonMatch) {
    const inner = dict.get(colonMatch[1].trim());
    if (inner !== undefined) return `${inner}:`;
  }
  const arrowMatch = core.match(/^(.+?)\s*→$/);
  if (arrowMatch) {
    const inner = dict.get(arrowMatch[1].trim());
    if (inner !== undefined) return `${inner} →`;
  }
  const dotPrefix = core.match(/^·\s*(.+)$/);
  if (dotPrefix) {
    const inner = lookupNormalized(dotPrefix[1].trim(), dict);
    if (inner !== undefined) return `· ${inner}`;
  }
  const dotSuffix = core.match(/^(.+?)\s*·$/);
  if (dotSuffix) {
    const inner = lookupNormalized(dotSuffix[1].trim(), dict);
    if (inner !== undefined) return `${inner} ·`;
  }
  return undefined;
}

function translateSingleLine(
  core: string,
  dict: ReadonlyMap<string, string>,
): string {
  if (!core) return core;

  const exact = lookupNormalized(core, dict);
  if (exact !== undefined) return exact;

  // Duration: "1 giờ 05 phút", "2 giờ", "45 phút"
  const hmMatch = core.match(/^(\d+)\s+giờ\s+(\d+)\s+phút$/i);
  if (hmMatch) return `${hmMatch[1]} hr ${hmMatch[2]} min`;
  const hMatch = core.match(/^(\d+)\s+giờ$/i);
  if (hMatch) return `${hMatch[1]} hr`;
  const mMatch = core.match(/^(\d+)\s+phút$/i);
  if (mMatch) return `${mMatch[1]} min`;

  // Percentage completion: "50% hoàn thành"
  const pctMatch = core.match(/^(\d+)%\s+hoàn thành$/i);
  if (pctMatch) return `${pctMatch[1]}% complete`;

  // Pagination: "Trang 1 / 5" or "Trang 2/5"
  const pageMatch = core.match(/^Trang\s+(\d+)\s*\/\s*(\d+)$/i);
  if (pageMatch) return `Page ${pageMatch[1]} / ${pageMatch[2]}`;

  // Parenthesized counts: "Bình luận (3)", "Trên thiết bị này (2)"
  const parenCount = core.match(/^(.+?)\s*\((\d+)\)$/);
  if (parenCount) {
    const head = lookupNormalized(parenCount[1].trim(), dict);
    if (head !== undefined) return `${head} (${parenCount[2]})`;
  }

  // Count + unit: "12 sản phẩm", "1 gian hàng", "8 bài học"
  const countUnit = core.match(/^(\d[\d.,]*)\s+([^\d·]+)$/);
  if (countUnit) {
    const unit = countUnit[2].trim();
    if (UNIT_MAP[unit.toLowerCase()]) {
      return pluralize(countUnit[1], unit);
    }
  }

  // Prefixed dynamic patterns
  const prefixPatterns: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
    [
      /^Tham gia nhóm\s+(.+)$/,
      (m) => `Join group ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Đã tham gia nhóm\s+(.+)$/,
      (m) => `Joined group ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Rời nhóm\s+(.+)$/,
      (m) => `Leave group ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Báo cáo\s+(.+)$/,
      (m) => `Report ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Chương\s+(\d+)(.*)$/,
      (m) =>
        `Chapter ${m[1]}${m[2] ? translateSingleLine(m[2], dict) : ""}`,
    ],
    [
      /^Bài\s+(\d+)(.*)$/,
      (m) => `Lesson ${m[1]}${m[2] ? translateSingleLine(m[2], dict) : ""}`,
    ],
    [
      /^Đã sao chép mã\s+(.+?)\.?$/,
      (m) => `Copied code ${m[1]}.`,
    ],
    [
      /^Chưa thể sao chép tự động\. Bạn có thể chọn và sao chép mã\s+(.+?)\s+trên thẻ\.$/,
      (m) =>
        `Could not copy automatically. You can select and copy code ${m[1]} on the card.`,
    ],
    [
      /^Đang hiệu lực đến\s+(.+)$/,
      (m) => `Active until ${m[1]}`,
    ],
    [
      /^Hiệu lực đến\s+(.+)$/,
      (m) => `Valid until ${m[1]}`,
    ],
    [
      /^Có hiệu lực đến\s+(.+)$/,
      (m) => `Valid until ${m[1]}`,
    ],
    [
      /^Đơn vị tổ chức:\s*(.+)$/,
      (m) => `Organizer: ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Ngày cấp:\s*(.+)$/,
      (m) => `Issued: ${m[1]}`,
    ],
    [
      /^Kết thúc:\s*(.+)$/,
      (m) => `Ends: ${m[1]}`,
    ],
    [
      /^Điểm:\s*(.+)$/,
      (m) => `Score: ${m[1]}`,
    ],
    [
      /^Nguồn:\s*(.+)$/,
      (m) => `Source: ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Phiên bản\s+(.+)$/,
      (m) => `Version ${m[1]}`,
    ],
    [
      /^Ưu đãi từ\s+(.+)$/,
      (m) => `Offer from ${translateSingleLine(m[1].trim(), dict)}`,
    ],
    [
      /^Đã tiếp nhận báo cáo\. Mã tiếp nhận:\s*(.+)$/,
      (m) => `Report received. Tracking code: ${m[1]}`,
    ],
  ];

  for (const [re, format] of prefixPatterns) {
    const match = core.match(re);
    if (match) return format(match);
  }

  // Compound "A · B · C" segments
  if (core.includes(" · ")) {
    const parts = core.split(" · ");
    let changed = false;
    const translated = parts.map((part) => {
      const next = translateSingleLine(part.trim(), dict);
      if (next !== part.trim()) changed = true;
      return next;
    });
    if (changed) return translated.join(" · ");
  }

  return core;
}

export function translateText(
  raw: string,
  dict: ReadonlyMap<string, string> | undefined,
): string {
  if (!dict || !raw) return raw;

  // Fast path: exact match
  const exact = dict.get(raw);
  if (exact !== undefined) return exact;

  // Preserve leading and trailing whitespace
  const leading = raw.match(/^\s*/)?.[0] ?? "";
  const trailing = raw.match(/\s*$/)?.[0] ?? "";
  const trimmed = raw.slice(leading.length, raw.length - trailing.length);
  if (!trimmed) return raw;

  // Exact match on whitespace-collapsed text (handles multi-line JSX literals)
  const collapsed = trimmed.replace(/\s+/g, " ");
  const collapsedMatch = translateSingleLine(collapsed, dict);
  if (collapsedMatch !== collapsed) {
    return leading + collapsedMatch + trailing;
  }

  // Multi-line text (e.g. policy body paragraphs separated by newlines)
  if (trimmed.includes("\n")) {
    const lines = trimmed.split("\n");
    let changed = false;
    const translatedLines = lines.map((line) => {
      const norm = line.replace(/\s+/g, " ").trim();
      if (!norm) return line;
      const next = translateSingleLine(norm, dict);
      if (next !== norm) {
        changed = true;
        return next;
      }
      return line;
    });
    if (changed) return leading + translatedLines.join("\n") + trailing;
  }

  return raw;
}

export function hasVietnameseDiacritics(text: string): boolean {
  return VI_DIACRITIC.test(text);
}
