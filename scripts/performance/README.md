## Hiệu năng và chuyển động trên web

Chạy bản build Next từ thư mục gốc bằng `pnpm --filter web build` và `pnpm --filter web start -H 127.0.0.1 -p 3058`. Mở một terminal khác rồi chạy các lệnh sau.

```sh
node scripts/performance/route-smoke.mjs
node scripts/performance/route-smoke.mjs --extended
node scripts/performance/route-smoke.mjs --motion
```

Kịch bản dùng Chrome cục bộ và chặn kết nối ra ngoài. Các API dùng dữ liệu mẫu, danh mục và CMS có độ trễ giả lập 150 ms. Lượt mặc định mở 19 URL ở chiều rộng 1.280 px và kiểm tra chuyển màn ở 1.280 px và 390 px. Lượt mở rộng kiểm tra 29 URL khác ở 390 px và chuyển ngôn ngữ. Các trang cần quyền được kiểm tra ở trạng thái khách, gồm cả chuyển về đăng nhập. Lượt `--motion` chỉ chạy kiểm tra chuyển động, lịch sử, tiêu điểm và hai chế độ giảm chuyển động. Cổng có thể đặt qua ADMIN_QA_PORT.

### Đối chiếu ngày 27/12/2026

Đơn vị KiB dựa trên decodedBodySize, tức dung lượng sau giải nén của tài nguyên khi mở mới từng trang. Cùng một môi trường và bộ dữ liệu mẫu được dùng cho hai lượt. Kết quả có thể thay đổi theo bản build và thao tác tải trước.

| Màn hình | JS trước | JS sau | CSS trước | CSS sau | Lượt gọi danh mục trước → sau |
| --- | ---: | ---: | ---: | ---: | ---: |
| Trang chủ | 2601 | 1348 | 286 | 157 | 1 → 1 |
| Sản phẩm | 2601 | 1348 | 286 | 157 | 1 → 1 |
| Admin, khách | 2601 | 1375 | 286 | 228 | 1 → 0 |
| Academy | 2653 | 1401 | 303 | 174 | 1 → 0 |
| Community | 2641 | 1390 | 295 | 166 | 1 → 0 |
| Business | 2601 | 1396 | 286 | 179 | 1 → 1 |
| Đăng nhập | 2601 | 1548 | 286 | 239 | 1 → 0 |
| Giỏ hàng, khách | 2601 | 1348 | 286 | 157 | 1 → 0 |

Trang chủ gọi CMS 3 lần thay vì 4 lần nhờ tái sử dụng danh sách câu chuyện. Trong lần đo, tổng dịch chuyển bố cục không kèm tương tác trên trang chủ giảm từ 0,977 xuống 0,001. Các số về thời gian vẽ và dịch chuyển bố cục chỉ dùng để chẩn đoán ở máy cục bộ. Khi trình duyệt chưa báo LCP, bỏ qua giá trị trống. Cần số đo thực địa riêng để kết luận về tốc độ trên Production.

Trong cặp lượt đo trước và sau, thời gian hiển thị phần tử nội dung lớn nhất (LCP) của trang chủ là 1.792 → 1.380 ms, danh sách sản phẩm 856 → 580 ms, Admin ở trạng thái khách 568 → 308 ms và Business 752 → 472 ms. Trang đăng nhập là 256 → 300 ms và Ưu đãi 168 → 352 ms. Thời gian đo từng lần có dao động, đặc biệt trên Ưu đãi, nên cần kiểm tra lại trên thiết bị thật.

`pnpm check`, build web, 98 bài kiểm thử, hai lượt kiểm tra URL và kiểm tra chuyển động đều đạt trên máy. Kịch bản Chrome riêng cho chi tiết sản phẩm, thanh toán, tin nhắn, đăng ký người bán và Admin dùng phiên và dữ liệu giả lập. Kiểm tra đăng ký theo luồng hiện tại chỉ cho phép một hồ sơ mỗi tài khoản và khóa loại chủ thể sau lần lưu đầu.

# Phase 1 local performance checks

Run from the project root against a dedicated synthetic environment on loopback. The default is port 3340. Keep benchmark output outside the source tree unless saving reviewed evidence.

```sh
pnpm --filter web build
pnpm --filter web start -H 127.0.0.1 -p 3340
```

In another terminal, run the catalog and mobile smoke checks.

```sh
node scripts/performance/load.mjs --smoke
EVIDENCE=/tmp/enab-lcp BROWSER_BIN=/usr/bin/brave node scripts/performance/mobile-lcp.mjs --smoke
```

## D01 and D03 mixed workload

The runner defaults to 50 concurrent sessions, a five-minute warm-up and a 30-minute sample. It cycles through 70% browse, 20% cart and checkout, and 10% seller operations. Each worker pauses 100 ms between requests. It reports successful HTTP round-trip p95, HTTP 5xx rates, rejected requests and connection or timeout failures. Failures exit nonzero. HTTP timing includes local transport and reading the response. Partner wait needs separate instrumentation, and the thresholds are 1 second for search and order detail and 2 seconds for draft and order creation.

Point `ENAB_LOAD_SCENARIO` at a local JSON file that describes the same seeded dataset served by the configured endpoints. The fixture counts are declarations. Confirm 10,000 sample SKUs and 1,000 sample orders when seeding and keep enough inventory available for the whole workload. Provide one session object per worker. Tokens are read from the named environment variables. Keep the scenario private if it contains fixture details.

This abbreviated configuration shows the request mapping. Route names represent the integrated test environment and should be mapped to its real routes. Duplicate the session shape with distinct seeded buyer and seller identities for all 50 workers.

```json
{
  "synthetic": true,
  "skuCount": 10000,
  "orderCount": 1000,
  "sessions": [
    {
      "buyer": "ENAB_BENCH_BUYER_1",
      "seller": "ENAB_BENCH_SELLER_1",
      "values": {
        "skuId": "sample-sku-1",
        "orderId": "sample-order-1",
        "storeId": "sample-store-1"
      }
    }
  ],
  "requests": [
    { "operation": "search", "url": "/api/products?q=tui&limit=12" },
    { "operation": "readProduct", "url": "/api/products?id=1" },
    {
      "operation": "readOrder",
      "url": "/api/buyer/orders/{{orderId}}",
      "tokenRole": "buyer"
    },
    {
      "operation": "cart",
      "url": "/api/buyer/cart",
      "method": "POST",
      "tokenRole": "buyer",
      "body": { "skuId": "{{skuId}}", "quantity": 1 }
    },
    {
      "operation": "saveDraft",
      "url": "/api/seller/drafts",
      "method": "POST",
      "tokenRole": "seller",
      "body": {
        "id": "{{requestId}}",
        "storeId": "{{storeId}}",
        "name": "Benchmark draft"
      }
    },
    {
      "operation": "createOrder",
      "url": "/api/buyer/orders",
      "method": "POST",
      "tokenRole": "buyer",
      "body": {
        "storeId": "{{storeId}}",
        "recipient": "Benchmark buyer",
        "deliveryAddress": "Synthetic address",
        "lines": [{ "skuId": "{{skuId}}", "quantity": 1 }]
      }
    }
  ]
}
```

Each write receives a unique `Idempotency-Key`, also available as `{{requestId}}`. Map each operation to a route and payload it accepts. URLs may be absolute when storefront and API use different loopback ports. Set `ENAB_LOAD_USERS`, `ENAB_WARMUP_SECONDS` and `ENAB_LOAD_SECONDS` to shorten a dry run. Repeat the complete profile before using the results for acceptance.

```sh
ENAB_LOAD_SCENARIO=/tmp/enab-perf-scenario.json node scripts/performance/load.mjs
```

## D02 mobile LCP

Run `node scripts/performance/mobile-lcp.mjs` for 30 navigations per page and p75 against 2,500 ms. The harness uses a fresh Pixel 7 browser context per navigation, disables HTTP cache and service workers, emulates 80 ms latency and 4/1 Mbps, and throttles CPU by 4×. The Seller Hub case signs into Nhà Mây before timing the navigation. LCP uses the last candidate observed two seconds after page load. Compare the lab results with 30 runs per route on a representative physical phone for D02 acceptance.

## 17 December 2026 smoke result

- A 2-session catalog smoke recorded 53 successful requests in three seconds with zero HTTP errors. Search p95 was 25 ms and product lookup p95 was 39 ms. [Raw report](evidence/catalog-smoke.json)
- One mobile emulation per route measured 1,604 ms for home, 2,216 ms for product and 2,148 ms for Seller Hub. [Raw report](evidence/mobile-smoke.json)
- Pages captured during the run. [Home](evidence/home.jpg), [product](evidence/product.jpg), [Seller Hub](evidence/seller-hub.jpg)

D01 and D03 acceptance requires the integrated endpoints and seeded dataset. D02 acceptance requires the full sample on representative device hardware.

## 30-sample mobile checks

The [first run](evidence/mobile-before.json) recorded p75 LCP of 1,496 ms for home, 3,248 ms for product detail and 1,652 ms for Seller Hub. Product detail exceeded 2,500 ms because its initial public content waited on the browser catalog request. Known demo products now render from the public catalog on the server, with high priority for the primary image. The purchase buttons remain disabled until the catalog refresh completes. Remote and unknown items still wait for the service.

A [second 30-sample run](evidence/mobile-product.json) on product detail measured 668 ms at p75. Reproduce it using the following command with the same server, browser and emulation settings. This measures rendering of the primary content. It does not measure when purchase controls become usable. Concurrent local checks may affect absolute timings.

```sh
ENAB_LCP_PAGE=product node scripts/performance/mobile-lcp.mjs
```

The disposable API verification script also checks [fixture volume](../../apps/api/test/operations/volume.sql) with 50 seller and buyer pairs, 10,000 SKUs and 1,000 linked orders. That transaction rolls back before the API tests. Running the full workload still needs integrated services with a common fixture.
