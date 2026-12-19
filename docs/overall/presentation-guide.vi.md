# enab. • Hướng dẫn trình bày phần backend dành cho người bán

**Cường · Giai đoạn 1 · Nhánh `Cuog`**
[Bản tiếng Anh](presentation-guide.md) · [Tài liệu bàn giao](handoff.md) · [Cài đặt và tích hợp](../frontend/README.md) · [Danh sách API](../frontend/routes.md)

Nếu chỉ có 30 giây, dùng đoạn mở đầu. Nếu có 5 phút, chạy thử các lệnh trước buổi họp rồi trình diễn việc cấp và thu hồi quyền. Khi được hỏi sâu hơn, mở [phần hỏi đáp](#hoi-dap) hoặc [bảng thuật ngữ](#thuat-ngu).

## 1. Mở đầu trong 30 giây

> Mình phụ trách phần xử lý phía máy chủ cho các chức năng của người bán. Ví dụ, một chủ shop muốn nhờ người khác viết mô tả sản phẩm nhưng vẫn muốn giữ kín doanh thu. Chủ shop có thể cấp quyền sửa đúng một bản nháp, xem lịch sử chỉnh sửa rồi thu hồi quyền. Mình đã kiểm thử thủ công phần xác thực và hỗ trợ người bán trên Swagger. Các phần đơn hàng, hoàn tiền và đối soát đã có kiểm thử tự động và vẫn cần kiểm tra cùng nhóm giao diện.

**Nếu quên ý giữa chừng**, quay lại ba câu hỏi. Ai đang thao tác? Người đó được phép làm gì? Sau thao tác, dữ liệu thay đổi ra sao?

## 2. Nhóm đã triển khai công việc như thế nào?

1. **Phân tích yêu cầu.** Từ [danh sách yêu cầu được giao](requirements-tracker.md), mình xác định người thực hiện, dữ liệu liên quan, thao tác được phép và tình huống hệ thống phải từ chối. A–G là các phần việc trong giai đoạn 1.
2. **Xây dựng API.** Nhóm dùng TypeScript, Node.js 22 và NestJS theo lựa chọn công nghệ chung. Mỗi chức năng có đường dẫn, phương thức HTTP, dữ liệu đầu vào và kết quả mong đợi.
3. **Tích hợp cơ sở dữ liệu.** Mình đối chiếu bộ SQL v2.0 với tài liệu thiết kế v2.1. Nhóm giữ nguyên các tệp SQL được cung cấp và bổ sung [các tập lệnh cập nhật](../../apps/api/shared/sql). Bản đang dùng cục bộ là `2.1-cuog.2`, cần trưởng nhóm duyệt trước khi dùng chung.
4. **Kiểm thử và sửa lỗi.** Nhóm kiểm tra cả thao tác hợp lệ, thao tác bị từ chối và trường hợp hai yêu cầu đến cùng lúc. Khi kiểm thử thủ công, mình phát hiện phiên đăng nhập hết hạn và bổ sung lệnh cấp lại phiên cho đúng tài khoản cũ.
5. **Bàn giao.** Mã nguồn được đưa lên nhánh `Cuog`. Tài liệu liệt kê 87 tổ hợp phương thức HTTP và đường dẫn, kể cả các API mô phỏng. Một yêu cầu nghiệp vụ có thể cần nhiều API.

### Luồng xử lý một yêu cầu

```mermaid
flowchart TD
  A["Giao diện hoặc Swagger gửi yêu cầu"] --> B{"Phiên còn hiệu lực?"}
  B -->|Không| C["401 • Cần xác thực lại"]
  B -->|Có| D{"Dữ liệu đầu vào hợp lệ?"}
  D -->|Không| E["400 • Sửa dữ liệu"]
  D -->|Có| F{"Có quyền trên bản nháp này?"}
  F -->|Không| G["403 • Từ chối truy cập"]
  F -->|Có| H{"Phiên bản còn khớp?"}
  H -->|Không| I["409 • Tải lại bản mới"]
  H -->|Có| J["Lưu thay đổi và ghi nhật ký"]
  J --> K["200 • Trả bản nháp đã cập nhật"]
```

> Khi người hỗ trợ bấm Lưu, phía máy chủ kiểm tra phiên, dữ liệu gửi lên, quyền trên bản nháp và số phiên bản. Chỉ khi các điều kiện đều đạt thì hệ thống mới lưu nội dung và ghi lại ai đã sửa.

## 3. Kịch bản trình diễn trong 5 phút

**Chuẩn bị trước buổi họp.** Dùng dữ liệu giả. Mở Docker Desktop, dùng Node.js 22 và pnpm 12.25.1. Nếu mới tải dự án, làm theo [hướng dẫn cài đặt lần đầu](../frontend/README.md). Mở hai cửa sổ PowerShell trong `apps/api`. Giữ kín mã phiên, mã mời và nội dung đầy đủ của biến `$s`. Chỉ chiếu kết quả cần giải thích.

**Cửa sổ 1** — Nếu API dùng cơ sở dữ liệu chung đã chạy, bỏ qua bước này. Nếu chưa, chạy lần lượt rồi để cửa sổ mở.

```powershell
docker compose up -d --wait
pnpm.cmd shared:migrate
pnpm.cmd build
pnpm.cmd shared:start
```

### Phút 1 • Xác nhận hệ thống và tài khoản

Trong **cửa sổ 2**, chọn đúng một trong hai cách sau.

**Cách A — Dùng lại shop đã tạo.** Nhập mã shop đã lưu khi được hỏi. Lệnh cấp phiên mới có thời hạn một giờ cho sáu tài khoản thử nghiệm và giữ nguyên dữ liệu kinh doanh.

```powershell
$store = Read-Host 'Nhap UUID cua shop demo'
$raw = pnpm.cmd --silent shared:refresh --store $store
if ($LASTEXITCODE -ne 0) { throw 'Kiem tra ma shop va PostgreSQL' }
$s = $raw | ConvertFrom-Json
Remove-Variable raw
```

**Cách B — Tạo shop mới.** Chỉ dùng nếu chưa có shop hoặc muốn bộ dữ liệu riêng cho buổi trình diễn.

```powershell
$s = node dist/shared/demo.js | Out-String | ConvertFrom-Json
$s.storeId
```

**Sau cả hai cách**, chạy khối sau trong cùng cửa sổ.

```powershell
$api = 'http://127.0.0.1:3100/api'
$owner = @{ Authorization = "Bearer $($s.owner.token)" }
$helper = @{ Authorization = "Bearer $($s.other.token)" }
(Invoke-RestMethod "$api/health").data.status
(Invoke-RestMethod "$api/me" -Headers $owner).data.userId -eq $s.owner.id
```

Kết quả mong đợi là `ok` và `True`. Mở [Swagger](http://127.0.0.1:3100/docs) nếu cần giới thiệu danh sách API. Nếu nhận 401 giữa buổi, chạy lại cách A và khối tạo `$owner`, `$helper`. Giữ nguyên mã bản nháp và mã lời mời đang dùng.

### Phút 2–3 • Cho cả nhóm thấy quyền thay đổi

**Bước 1.** Chủ shop tạo một bản nháp riêng cho buổi trình diễn. Hàm `Get-HelperDraftStatus` thử đọc bản nháp bằng tài khoản người hỗ trợ và in mã HTTP. Mỗi lần chạy lại cả khối sẽ tạo một bản nháp mới.

```powershell
$id = [guid]::NewGuid().ToString()
$draft = "$api/seller/drafts/$id"
$body = @{id=$id; storeId=$s.storeId; name='Túi vải dùng thử'} | ConvertTo-Json
(Invoke-RestMethod "$api/seller/drafts" -Method Post -Headers $owner -ContentType 'application/json; charset=utf-8' -Body $body).data
function Get-HelperDraftStatus {
    try {
        (Invoke-WebRequest $draft -Headers $helper -UseBasicParsing -ErrorAction Stop).StatusCode
    } catch {
        if (!$_.Exception.Response) { throw }
        [int]$_.Exception.Response.StatusCode
    }
}
Get-HelperDraftStatus
```

**Mong đợi** — Bản nháp có `revision = 1`. Người hỗ trợ nhận **403**.

> Người này đã đăng nhập thành công, nhưng chủ shop chưa cấp quyền xem bản nháp.

**Bước 2.** Chủ shop mời người hỗ trợ sửa bản nháp trong 7 ngày. Người nhận dùng tài khoản của mình để chấp nhận. Bản chạy cục bộ trả mã mời trực tiếp để mô phỏng bước gửi qua email.

```powershell
$body = @{draftId=$id; email="$($s.other.id)@example.test"; permission='edit'; days=7} | ConvertTo-Json
$grant = (Invoke-RestMethod "$api/seller/delegations" -Method Post -Headers $owner -ContentType 'application/json' -Body $body).data
$grant.status
$accept = @{token=$grant.localToken} | ConvertTo-Json
(Invoke-RestMethod "$api/delegations/$($grant.id)/accept" -Method Post -Headers $helper -ContentType 'application/json' -Body $accept).data.status
Remove-Variable accept
Get-HelperDraftStatus
```

**Mong đợi** — `pending` (chờ chấp nhận), `active` (quyền có hiệu lực), rồi **200** (đọc được bản nháp).

> Mã phiên cho biết ai đang thao tác. Mã mời gắn với lời mời cụ thể. Hệ thống còn đối chiếu email của người nhận để tránh việc người khác dùng mã mời đó.

**Bước 3.** Người hỗ trợ sửa mô tả. Chủ shop thu hồi quyền, kiểm tra nội dung đã lưu và xem nhật ký.

```powershell
$edit = @{revision=1; description='Túi vải tái sử dụng có quai gia cố'} | ConvertTo-Json
(Invoke-RestMethod $draft -Method Patch -Headers $helper -ContentType 'application/json; charset=utf-8' -Body $edit).data.revision
$grantUrl = "$api/seller/delegations/$($grant.id)"
(Invoke-RestMethod "$grantUrl/revoke" -Method Post -Headers $owner -ContentType 'application/json' -Body '{}').data.status
Get-HelperDraftStatus
(Invoke-RestMethod $draft -Headers $owner).data | Select-Object revision,description
(Invoke-RestMethod "$grantUrl/audit" -Headers $owner).data | Select-Object action,createdAt
```

**Mong đợi** — Phiên bản tăng lên **2**, trạng thái quyền là `revoked` và người hỗ trợ nhận **403** khi đọc lại. Chủ shop vẫn thấy mô tả vừa sửa. Nhật ký có các thao tác mời, chấp nhận, xem, sửa và thu hồi.

> Kết quả cần nhớ là **403 → 200 → 403**. Cùng một người, cùng một bản nháp, nhưng quyền truy cập thay đổi theo quyết định của chủ shop. Nội dung đã sửa hợp lệ vẫn được giữ lại.

### Phút 4 • Mở mã nguồn và giải thích một lần lưu

Dùng ví dụ `PATCH /api/seller/drafts/{id}`. Người hỗ trợ gửi mô tả mới kèm `revision = 1`.

| Mở tệp nào? | Giải thích thế nào? |
| --- | --- |
| [Guard](../../apps/api/src/auth/auth.guard.ts) và [dịch vụ phiên](../../apps/api/src/auth/session.service.ts) | Máy chủ tính giá trị băm SHA-256 của mã nhận được, tìm phiên tương ứng, kiểm tra thời hạn, trạng thái thu hồi và tài khoản. Phiên không hợp lệ trả 401. |
| [Controller](../../apps/api/src/seller/seller.controller.ts) và [quy tắc Zod](../../apps/api/src/seller/contracts.ts) | NestJS chuyển yêu cầu đến đúng hàm. Zod kiểm tra mã bản nháp, số phiên bản và các trường được phép sửa. Gửi thêm `price` vào thao tác này sẽ nhận 400. |
| [Mô-đun dùng chung](../../apps/api/src/shared/shared.module.ts) và [xử lý nghiệp vụ](../../apps/api/src/shared/seller.ts) | NestJS cấp cho controller đối tượng `SharedDrafts`. Dịch vụ khóa dòng dữ liệu, kiểm tra quyền và so sánh phiên bản. Thiếu quyền trả 403. Dùng bản cũ trả 409. |
| [Giao dịch cơ sở dữ liệu](../../apps/api/src/shared/base.ts) | Drizzle gửi truy vấn có tham số đến PostgreSQL. Việc sửa và ghi nhật ký nằm trong cùng một giao dịch. Nếu một bước lỗi, cơ sở dữ liệu hoàn tác các thay đổi trong giao dịch đó. |
| [Khởi tạo API](../../apps/api/src/bootstrap.ts) và [xử lý lỗi](../../apps/api/src/common/error.filter.ts) | Giao diện nhận kết quả trong `data` hoặc thông tin lỗi trong `error`. Khi báo lỗi cho nhóm, gửi kèm `X-Request-Id` để tra cứu. |

### Phút 5 • Dùng một đơn hàng để giải thích phần C–G

[Chương trình tạo dữ liệu mẫu](../../apps/api/src/shared/fixture.ts) tạo một đơn đã thanh toán, đang chờ người bán xác nhận, gồm hai túi giá 150.000 đồng mỗi chiếc. Có thêm một đơn đã hủy. Ví dụ dưới đây chỉ tính đơn đầu tiên, giả sử không có phí vận chuyển hoặc giảm giá, khoản hoàn tiền đã xử lý trước khi lập kỳ đối soát và kỳ này chỉ có một đơn đủ điều kiện.

```mermaid
flowchart LR
  A["Chờ xác nhận"] --> B["Đã xác nhận"]
  B --> C["Đang chuẩn bị"]
  C -->|"Đóng gói và bàn giao"| D["Đang giao"]
  D -->|"Đơn vị vận chuyển báo giao thành công"| E["Đã giao"]
  E -->|"Vận hành xác nhận"| F["Hoàn tất"]
```

| Phần | Cách kể cho nhóm |
| --- | --- |
| C · [Đơn hàng](../../apps/api/src/shared/orders.ts) | Hệ thống giữ trước hai túi khi đặt hàng. Chủ shop xác nhận, chuẩn bị, đóng gói và bàn giao. Đơn vị vận chuyển mô phỏng báo đã giao. Bộ phận vận hành xác nhận hoàn tất. Chủ shop không thể tự đánh dấu hoàn tất. |
| D · [Hậu mãi](../../apps/api/src/shared/after.ts) | Khách báo một túi bị lỗi. Shop phản hồi, bộ phận vận hành duyệt, bộ phận tài chính mô phỏng hoàn 150.000 đồng. Nếu khách yêu cầu trả thêm cả hai túi, hệ thống từ chối vì tổng số lượng vượt quá số đã mua. |
| E · [Tài chính](../../apps/api/src/shared/finance.ts) | Nhân viên tài chính tổng hợp tiền bán hàng, tiền hoàn và phí vào một kỳ đối soát. Sau khi kiểm tra và phê duyệt mới thực hiện chi trả mô phỏng. |
| F · [Hiệu quả kinh doanh](../../apps/api/src/shared/growth.ts) | Người bán nhập thêm chi phí đóng gói. Chi phí này làm giảm lợi nhuận ước tính của shop. Số tiền sàn chi trả vẫn giữ nguyên. Phần F còn có thống kê sản phẩm, mã giảm giá và phản hồi đánh giá. |
| G · [Kiểm thử tích hợp](../../apps/api/test/schema.shared.ts) | Theo dõi cùng một đơn qua các bước, kiểm tra quyền, số tiền và kết quả khi gửi lại yêu cầu. Khi ghép giao diện, nhóm cần kiểm tra thêm sau khi tải lại trang và khi dùng hai tài khoản khác nhau. |

| Khoản mục | Số tiền |
| --- | ---: |
| Giá trị hai túi bán ra | 300.000 đ |
| Trừ tiền hoàn cho khách | −150.000 đ |
| Trừ phí sàn giả định | −5.000 đ |
| **Sàn cần trả cho shop** | **145.000 đ** |
| Trừ chi phí đóng gói do shop nhập | −1.000 đ |
| **Lợi nhuận ước tính theo chi phí đã nhập** | **144.000 đ** |

> Nếu được hỏi “Shop thực nhận bao nhiêu?”, mình trả lời là trong ví dụ này sàn cần chuyển 145.000 đồng. Sau khi trừ chi phí đóng gói đã nhập, hệ thống ước tính còn 144.000 đồng. Nếu chưa nhập giá vốn hay các chi phí khác thì chưa thể kết luận đó là lãi ròng thực tế.

<a id="hoi-dap"></a>

## 4. Câu hỏi có thể gặp và cách trả lời

**1. Tại sao phải kiểm tra quyền ở máy chủ khi giao diện đã ẩn nút Sửa?**

Người dùng vẫn có thể gửi yêu cầu trực tiếp đến API. Vì vậy máy chủ phải kiểm tra quyền trên đúng bản nháp trong mỗi lần đọc hoặc sửa. Có thể minh họa bằng bước thu hồi ở trên.

**2. Xác thực khác phân quyền thế nào? Em từng gặp lỗi gì liên quan?**

Xác thực trả lời “Bạn là ai?”, phân quyền trả lời “Bạn được làm gì trên dữ liệu này?”. Khi chạy B8, mình chờ 403 nhưng nhận 401. Kiểm tra PostgreSQL cho thấy cả hai phiên đã hết hạn. Sau khi cấp lại phiên cho tài khoản cũ, chủ shop nhận 200 và người hỗ trợ chưa được mời nhận 403. Lệnh `shared:refresh` giữ nguyên bản nháp và thời hạn mỗi phiên vẫn là một giờ.

**3. Hai người cùng sửa một bản nháp thì sao?**

Cả hai cùng mở phiên bản 1. Người thứ nhất lưu thành công, phiên bản tăng lên 2. Khi người thứ hai gửi phiên bản 1, hệ thống trả 409. Giao diện cần giữ nội dung người đó đang gõ, tải bản mới và cho họ đối chiếu trước khi lưu lại.

**4. Nhờ người quen sửa bài có giống đặt dịch vụ hỗ trợ SEL-09.03 không?**

Ủy quyền cho phép một người cụ thể xem hoặc sửa một bản nháp. Còn SEL-09.03 cho phép chủ shop xem đối tác, phí, lịch và số chỗ còn lại rồi đặt dịch vụ hỗ trợ đăng bán hoặc đóng gói. Đặt chỗ không tự cấp quyền xem dữ liệu cho đối tác. Bản thử nghiệm chưa thu tiền thật.

**5. Nếu hai shop cùng đặt chỗ cuối cùng thì sao?**

[Dịch vụ đặt chỗ](../../apps/api/src/shared/assistance.service.ts) khóa dòng lịch, kiểm tra lại phí, giờ bắt đầu và sức chứa ngay trong giao dịch. Một shop đặt thành công, shop còn lại nhận 409 và cần chọn lịch khác. Khi hủy trước giờ bắt đầu, chỗ trống được trả lại.

**6. Nếu mạng chập chờn khiến người dùng bấm hai lần thì sao?**

Với cùng yêu cầu đặt chỗ, giao diện dùng lại `requestKey`. Máy chủ trả kết quả đã ghi nhận, không trừ thêm chỗ. Với chi trả, hệ thống cũng nhận biết thông báo thành công đã xử lý. Cần kiểm tra từng API vì cơ chế gửi lại có thể khác nhau.

**7. Vì sao dùng NestJS, PostgreSQL và Docker?**

NestJS giúp tách phần nhận yêu cầu khỏi quy tắc nghiệp vụ. PostgreSQL quản lý quan hệ giữa shop, đơn hàng và khoản hoàn tiền, đồng thời hỗ trợ giao dịch và khóa dữ liệu. Docker giúp các thành viên chạy cùng phiên bản PostgreSQL 17 trên máy cá nhân.

**8. Cơ sở dữ liệu của trưởng nhóm được dùng như thế nào?**

Trong PostgreSQL cục bộ, `enab` chứa dữ liệu nghiệp vụ chung, `cuog` chứa phần bổ sung như lịch và yêu cầu hỗ trợ, còn `public` chứa phiên thử nghiệm cùng dữ liệu cũ. Dữ liệu mẫu trên trình duyệt không tự đồng bộ sang PostgreSQL. Nhóm vẫn cần thống nhất việc chuyển dữ liệu và tích hợp Supabase.

**9. Vì sao có cả REST và Socket.IO?**

REST dùng để gửi, lưu và đọc tin nhắn sau khi kiểm tra quyền. Socket.IO báo cho giao diện bằng sự kiện `inbox.changed` khi có thay đổi. Giao diện gọi lại REST để lấy nội dung, thay vì đưa nội dung riêng tư vào tín hiệu thông báo.

**10. Đã hỗ trợ khả năng tiếp cận đến đâu?**

Backend lưu tùy chọn chế độ đơn giản, hỗ trợ trao đổi bằng văn bản và ủy quyền có giới hạn. Việc bố trí giao diện, giữ vị trí con trỏ, điều hướng bằng bàn phím và đọc thông báo bằng trình đọc màn hình còn cần kiểm tra cùng nhóm frontend.

**11. Em đã trực tiếp kiểm thử những gì?**

Mình đã kiểm thử thủ công phần A và B bằng Swagger. Lần chạy đầy đủ được ghi nhận ở [b14e574](https://github.com/qn98518-sketch/enab._e-commerce_platform_project/commit/b14e574) có 58 bài kiểm thử tự động đạt, gồm 15 bài kiểm thử đơn vị, 14 bài tích hợp trên cơ sở dữ liệu chung và 29 bài tích hợp trên cơ sở dữ liệu ban đầu. Mình chưa kiểm thử thủ công toàn bộ C–G. Nếu chưa chạy riêng [B23–B25](../backend/assistance.md), cần ghi rõ phần đặt dịch vụ mới có bằng chứng kiểm thử tự động.

**12. Có thể đưa hệ thống vào vận hành thật chưa?**

Hiện nhóm có thể tích hợp và kiểm thử trên máy cục bộ. Vận chuyển, đặt lịch với đối tác và chi trả vẫn dùng dữ liệu mô phỏng. Nhóm còn cần thống nhất chính sách nghiệp vụ, kết nối dịch vụ thật, hoàn thiện xác thực và kiểm tra giao diện. [Tài liệu bàn giao](handoff.md) liệt kê các quyết định còn mở.

**13. Em đã sử dụng AI như thế nào?**

Mình cung cấp yêu cầu và lựa chọn công nghệ của nhóm, theo dõi tiến độ, phát hiện phần SEL-09.03 còn thiếu và kiểm thử thủ công các phần đầu. Codex hỗ trợ viết mã, tạo và chạy kiểm thử, phân tích lỗi và soạn tài liệu. Mình có thể trình diễn luồng cấp quyền và chỉ ra đoạn mã xử lý từng bước.

<a id="thuat-ngu"></a>

## 5. Bảng tra nhanh Anh–Việt khi thuyết trình

| Thuật ngữ | Cách gọi tiếng Việt | Cách giải thích bằng ví dụ |
| --- | --- | --- |
| Backend / frontend | Phía máy chủ / phía giao diện | Giao diện hiện nút Lưu. Máy chủ quyết định có cho lưu hay không. |
| Workflow | Luồng nghiệp vụ | Các bước từ lúc mời đến lúc thu hồi quyền. |
| Functional requirement (FR) | Yêu cầu chức năng | Chủ shop có thể mời người hỗ trợ. |
| Non-functional requirement (NFR) | Yêu cầu phi chức năng | Mức độ dễ sử dụng, khả năng tiếp cận hoặc hiệu năng cần đạt. |
| API / endpoint | Giao diện lập trình / điểm truy cập API | Nói đơn giản là “chức năng mà giao diện có thể gọi”, chẳng hạn lấy danh sách đơn. |
| Request / response | Yêu cầu / phản hồi | Trình duyệt gửi mô tả mới, máy chủ trả phiên bản đã lưu. |
| Payload | Nội dung dữ liệu gửi hoặc nhận | Ví dụ gồm mô tả sản phẩm và số phiên bản. |
| Authentication / authorization | Xác thực / phân quyền, kiểm tra quyền | Biết người dùng là ai rồi mới xét họ được làm gì. |
| Session / bearer token | Phiên đăng nhập / mã xác thực gửi kèm yêu cầu | Phiên thử nghiệm tồn tại một giờ. Ai giữ mã còn hiệu lực có thể dùng phiên đó. |
| Delegation / revocation | Ủy quyền / thu hồi quyền | Chủ shop cho sửa một bản nháp rồi kết thúc quyền đó. |
| Draft / listing | Bản nháp / bài đăng bán | Một bài đăng có thể còn ở trạng thái nháp. |
| Revision | Số phiên bản | Mỗi lần lưu thay đổi hợp lệ, số này tăng lên. |
| Optimistic concurrency control | Kiểm soát đồng thời bằng phiên bản | Khi lưu, kiểm tra xem người khác đã sửa bản đang mở chưa. |
| Guard / validation | Bộ phận kiểm tra truy cập / kiểm tra dữ liệu | Kiểm tra phiên và kiểm tra trường dữ liệu là hai bước riêng. |
| Controller / service | Bộ điều khiển / lớp xử lý nghiệp vụ | Một bên tiếp nhận yêu cầu, bên kia áp dụng quy tắc của hệ thống. |
| Dependency injection | Cơ chế cung cấp đối tượng phụ thuộc | NestJS cấp cho controller đúng dịch vụ xử lý theo cấu hình. |
| ORM | Ánh xạ đối tượng và dữ liệu quan hệ | Drizzle giúp mã TypeScript làm việc với PostgreSQL. |
| Schema / migration | Lược đồ / tập lệnh cập nhật cơ sở dữ liệu | Lược đồ tổ chức các bảng. Mỗi lần cập nhật được lưu thành một bước có phiên bản. |
| Transaction / rollback | Giao dịch / hoàn tác | Nếu ghi nhật ký lỗi, thao tác sửa trong cùng giao dịch cũng bị hủy. |
| Row-level lock | Khóa ở cấp dòng dữ liệu | Hai shop cùng đặt chỗ cuối thì lần lượt kiểm tra cùng một dòng lịch. |
| Idempotency | Tính lũy đẳng | Có thể nói “gửi lại cùng yêu cầu mà không tạo thêm giao dịch”. |
| Audit log | Nhật ký thao tác | Cho biết ai đã sửa, xem hoặc thu hồi quyền và vào lúc nào. |
| Inventory reservation | Giữ trước hàng trong kho | Hai túi đã đặt được giữ lại để tránh bán quá số lượng. |
| Shipment / handover | Kiện hàng / bàn giao | Shop đóng gói và giao kiện cho đơn vị vận chuyển. |
| Return / refund | Trả hàng / hoàn tiền | Một bên liên quan đến hàng hóa, bên kia liên quan đến tiền. |
| Ledger / ledger entry | Sổ ghi nhận giao dịch / bút toán | Tiền bán, phí và hoàn tiền được ghi thành từng dòng. |
| Reconciliation / settlement | Đối soát / quyết toán theo kỳ | Đối chiếu các khoản phát sinh rồi xác định số tiền cần trả. |
| Payout / callback | Chi trả / thông báo kết quả từ hệ thống khác | Sau khi xử lý chi trả, nhà cung cấp gửi kết quả về hệ thống. |
| Mock / fixture | Thành phần mô phỏng / bộ dữ liệu mẫu | Đơn vị vận chuyển giả lập báo trạng thái cho một đơn thử nghiệm. |
| Unit / integration / regression test | Kiểm thử đơn vị / tích hợp / hồi quy | Kiểm tra một hàm, nhiều thành phần phối hợp, rồi kiểm tra lại chức năng cũ sau khi sửa. |
| Acceptance testing | Kiểm thử nghiệm thu | Nhóm xác nhận chức năng đáp ứng yêu cầu thực tế. |

**Câu kết**

> Phần mình có thể trình diễn hôm nay là cách hệ thống kiểm soát quyền và giữ dữ liệu nhất quán. Bước tiếp theo mình đề xuất là cùng nhóm frontend chạy trọn một đơn từ lúc xác nhận đến khi hoàn tiền và đối soát, rồi ghi lại những điểm cần thống nhất trước khi tích hợp dịch vụ thật.
