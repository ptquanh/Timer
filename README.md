# Test Timer

Đồng hồ quan sát tối giản cho bài test năng lực: **93 câu · 42 phút**. Chỉ có một giao diện, hai đồng hồ đếm ngược và không cần nhập số câu đã làm.

- **Từng câu:** đếm ngược theo tốc độ mục tiêu của phần hiện tại; tự bắt đầu lại khi đến mốc của câu kế tiếp.
- **Toàn bài:** đếm ngược từ 42:00; tự chuyển lần lượt qua bốn phần và kết thúc ở 00:00.

## Cấu trúc bài thi

| Phần thi | Câu | Thời gian | Đồng hồ từng câu |
| --- | ---: | ---: | ---: |
| Numerical Reasoning | 12 | 10 phút | 50 giây |
| Verbal Reasoning | 15 | 10 phút | 40 giây |
| Abstract Reasoning | 50 | 10 phút | 12 giây |
| Critical Thinking | 16 | 12 phút | 45 giây |

## Cách sử dụng

Bấm **Bắt đầu** và quan sát hai đồng hồ. Số câu hiển thị là **câu mục tiêu theo thời gian**, không phải số câu thực tế đã trả lời. Ví dụ, Numerical Reasoning chuyển sang câu mục tiêu 2 sau 50 giây, sau 10 phút tự chuyển sang Verbal Reasoning với 40 giây/câu.

Mặc định không có nghỉ giữa các phần. Nếu có thông báo nghỉ, có thể bật **Chờ xác nhận giữa các phần** trước khi bắt đầu: đồng hồ sẽ chờ bấm **Bắt đầu phần tiếp theo** và không tính thời gian nghỉ vào tổng 42 phút.

- Đổi màu khi còn 5 và 3 giây của câu mục tiêu, hoặc 60 và 10 giây của toàn bài.
- Âm thanh mặc định tắt. Bấm **Âm thanh** để bật tiếng tích tắc mỗi giây, một tiếng cảnh báo khi còn 3 giây của câu, một tiếng báo sang câu mới, hai tiếng báo chuyển phần và ba tiếng báo hết giờ toàn bài. Có thể tắt riêng **Tích tắc** mà vẫn giữ các âm báo. Trình duyệt có thể hạn chế âm thanh ở tab nền hoặc cần bấm bật lại sau khi tải trang; không phát lại hàng loạt âm đã bỏ lỡ. Trên iPad/Safari, dùng **Nghe thử** để mở hoặc khôi phục âm thanh sau khi bị gián đoạn. Kiểm tra âm lượng, chế độ im lặng và đầu ra Bluetooth nếu không nghe được.
- Các mốc hết giờ được lưu cục bộ và sử dụng thời gian tuyệt đối, không khởi động lại khi tải lại trang. Phiên quan sát toàn bài cũ được giữ nếu có đủ dữ liệu và chưa rút ngắn phần nào; các phiên chế độ cũ khác bắt đầu lại.
- Đây là đồng hồ độc lập, không tự đồng bộ với hệ thống thi. Chỉ sử dụng trong bài thi nếu quy định cho phép.

## Giao diện responsive

Hai đồng hồ nằm cạnh nhau trên máy tính và máy tính bảng; trên điện thoại dọc chúng tự xếp thành hai hàng chữ lớn. Cửa sổ thấp hoặc điện thoại ngang dùng bố cục gọn để cả hai đồng hồ dễ quan sát. Các nút có vùng chạm ít nhất 44 px, cảnh báo thời gian có cả màu và nhãn chữ, hỗ trợ giao diện sáng/tối và tùy chọn giảm chuyển động của thiết bị.

## Chạy trên máy

Mở `index.html` trong trình duyệt hoặc chạy:

```bash
python3 -m http.server 8000
```

Truy cập http://localhost:8000.

## GitHub Pages

Vào **Settings → Pages** trong repo, chọn **Deploy from a branch**, branch `main`, thư mục `/(root)`. Sau khi triển khai, truy cập https://ptquanh.github.io/Timer/.

## Kiểm thử

```bash
node --test tests/*.test.cjs
```

Kiểm tra cả hai đồng hồ quanh mốc chuyển câu/phần, hoàn tất toàn bài, tải lại trang, khoảng nghỉ tùy chọn, tương thích dữ liệu cũ thao tác giao diện mô phỏng, phân loại âm thanh theo mốc thời gian và bật/tắt tiếng tích tắc.
