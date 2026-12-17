# PostgreSQL local đã ngừng dùng

Từ bản rà soát ngày 18/12/2026, branch test chỉ dùng Supabase cùng project Auth. Không còn lệnh khởi động, seed hoặc kiểm thử kết nối PostgreSQL local; URL local bị từ chối ngay trong connector.

Dùng [Supabase](SUPABASE_CONNECTION.md), [README](../README.md), [báo cáo mới](../reviews/2026-12-18-supabase-only-audit.md). Bộ script cũ nằm ở dạng văn bản trong [archive](../archive/local-database/README.md), không còn dùng làm hướng dẫn vận hành.
