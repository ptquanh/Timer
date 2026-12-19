# Test Timer

Đồng hồ đếm ngược tối giản để luyện bài test năng lực (93 câu · 42 phút). Không cần cài thư viện, backend hay tài khoản.

## Cấu trúc bài thi

| Phần thi | Câu | Thời gian | Tốc độ mục tiêu |
| --- | ---: | ---: | ---: |
| Numerical Reasoning | 12 | 10 phút | 50 giây/câu |
| Verbal Reasoning | 15 | 10 phút | 40 giây/câu |
| Abstract Reasoning | 50 | 10 phút | 12 giây/câu |
| Critical Thinking | 16 | 12 phút | 45 giây/câu |

## Cách sử dụng

- Chọn **Toàn bài** hoặc luyện riêng một phần, rồi bấm **Bắt đầu**.
- Mặc định, mỗi phần có đồng hồ riêng. Khi hết giờ, phần kế tiếp tự bắt đầu ngay; thời gian dư khi kết thúc sớm không được cộng sang phần sau.
- Chỉ bật **Chờ xác nhận giữa các phần** nếu hệ thống thi có thông báo nghỉ. Khi đó, bấm **Bắt đầu phần tiếp theo** để tính giờ phần mới.
- Bấm **+1 câu đã làm** và **−1 câu** để theo dõi tiến độ thủ công. Nhịp cho câu còn lại là thời gian còn lại chia cho số câu chưa đánh dấu, làm tròn xuống. Đây không phải điểm bài thi.
- Cảnh báo đổi màu khi còn 60 và 10 giây; bật âm thanh nếu muốn nghe tiếng báo. Trình duyệt có thể hạn chế âm thanh ở tab nền.
- Phiên luyện không có nút tạm dừng; có thể kết thúc phần hoặc đặt lại sau khi xác nhận.
- Mốc hết giờ được lưu bằng thời gian tuyệt đối, nên đồng hồ không khởi động lại khi tải lại trang hoặc khi đổi tab. Tiến trình được lưu cục bộ bằng localStorage nếu trình duyệt cho phép. Nên dùng một tab duy nhất.

## Chạy trên máy

Mở `index.html` trong trình duyệt, hoặc chạy:

```bash
python3 -m http.server 8000
```

Truy cập http://localhost:8000.

## GitHub Pages

Trong repository, vào **Settings → Pages**, chọn **Deploy from a branch**, branch `main`, thư mục `/(root)`, rồi **Save**. Sau khi Pages triển khai thành công, website sẽ có địa chỉ https://ptquanh.github.io/Timer/.

## Kiểm thử

```bash
node --test tests/*.test.cjs
```

Kiểm thử state machine: cấu trúc bài thi, chuyển phần sát thời điểm hết giờ, vượt nhiều phần khi tab bị treo, chế độ chờ xác nhận, luyện riêng, đánh dấu câu, kết thúc sớm và phục hồi dữ liệu.

Kiểm thử kết nối giao diện: thao tác nút bấm, cảnh báo, tải lại, kết quả và đổi giao diện bằng DOM giả lập.
