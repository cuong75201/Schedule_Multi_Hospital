-- Dữ liệu giả lập cho PostgreSQL (dev/test). Chạy sau khi đã tạo schema.
-- Không ghi đè dữ liệu hiện có. Lịch và khung tiếp nhận được tạo cho ngày mai
-- theo giờ Việt Nam; chạy lại cùng ngày không tạo bản ghi trùng.
BEGIN;

CREATE TEMP TABLE carepath_demo_hospitals ON COMMIT DROP AS
SELECT
    md5('carepath-demo:hospital:' || code)::uuid AS hospital_id,
    code, name, city, doctor_name,
    (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1 AS demo_date
FROM (VALUES
    ('DEMO-HN',  'Bệnh viện Demo Hồ An',      'Hà Nội',     'Nguyễn An'),
    ('DEMO-HP',  'Bệnh viện Demo Hải Vân',    'Hải Phòng',  'Trần Bình'),
    ('DEMO-DN',  'Bệnh viện Demo Sông Hàn',   'Đà Nẵng',    'Lê Chi'),
    ('DEMO-HUE', 'Bệnh viện Demo Hương Giang','Huế',        'Phạm Dũng'),
    ('DEMO-HCM', 'Bệnh viện Demo Nam Phú',    'TP. HCM',    'Võ Hà'),
    ('DEMO-CT',  'Bệnh viện Demo Tây Đô',     'Cần Thơ',    'Đỗ Linh')
) AS demo(code, name, city, doctor_name);

INSERT INTO hospital (id, code, name, address, timezone, status, created_at, updated_at)
SELECT hospital_id, code, name, city || ' (địa chỉ minh họa)', 'Asia/Ho_Chi_Minh',
       'ACTIVE', LOCALTIMESTAMP, LOCALTIMESTAMP
FROM carepath_demo_hospitals
ON CONFLICT DO NOTHING;

-- Chỉ tạo dữ liệu phụ cho đúng UUID và mã demo, không gắn vào bệnh viện khác.
CREATE TEMP TABLE carepath_demo_links ON COMMIT DROP AS
SELECT d.*,
       md5('carepath-demo:doctor:' || d.code)::uuid AS doctor_id,
       md5('carepath-demo:schedule:' || d.code || ':' || d.demo_date)::uuid AS schedule_id
FROM carepath_demo_hospitals d
JOIN hospital h ON h.id = d.hospital_id AND h.code = d.code;

INSERT INTO department (id, hospital_id, code, name, status)
SELECT md5('carepath-demo:department:' || h.code || ':' || d.code)::uuid,
       h.hospital_id, d.code, d.name, 'ACTIVE'
FROM carepath_demo_links h
CROSS JOIN (VALUES ('NOI', 'Nội tổng quát'), ('CLS', 'Cận lâm sàng')) AS d(code, name)
ON CONFLICT DO NOTHING;

INSERT INTO service (id, hospital_id, department_id, code, name, duration_min, price,
                     requires_doctor_selection, status)
SELECT md5('carepath-demo:service:' || h.code || ':' || s.code)::uuid,
       h.hospital_id, d.id, s.code, s.name, s.duration_min, s.price, s.requires_doctor, 'ACTIVE'
FROM carepath_demo_links h
CROSS JOIN (VALUES
    ('NOI', 'KHAM-NOI', 'Khám nội tổng quát', 30, 200000, true),
    ('CLS', 'SIEU-AM', 'Siêu âm tổng quát', 20, 150000, false)
) AS s(department_code, code, name, duration_min, price, requires_doctor)
JOIN department d ON d.hospital_id = h.hospital_id AND d.code = s.department_code
ON CONFLICT DO NOTHING;

INSERT INTO hospital_policy (id, hospital_id, service_id, booking_advance_days, allow_overbooking,
                             overbooking_limit_pct, prevent_duplicate_booking, checkin_early_min,
                             checkin_late_min, cancel_cutoff_min, allow_self_cancel_after_cutoff,
                             no_show_after_min, priority_policy_enabled, created_at)
SELECT md5('carepath-demo:policy:' || h.code || ':default')::uuid,
       h.hospital_id, NULL, 30, false, 0, true, 30, 15, 120, false, 30, true, LOCALTIMESTAMP
FROM carepath_demo_links h
WHERE NOT EXISTS (
    SELECT 1 FROM hospital_policy p WHERE p.hospital_id = h.hospital_id AND p.service_id IS NULL
)
ON CONFLICT DO NOTHING;

-- Hồ sơ nhân sự mẫu, không tạo hoặc cấp quyền cho tài khoản đăng nhập.
INSERT INTO hospital_staff (id, hospital_id, full_name, role, status)
SELECT md5('carepath-demo:staff:' || code || ':admin')::uuid,
       hospital_id, 'Quản trị demo ' || city, 'ADMIN', 'ACTIVE'
FROM carepath_demo_links
ON CONFLICT DO NOTHING;

INSERT INTO hospital_staff (id, hospital_id, full_name, role, status)
SELECT md5('carepath-demo:staff:' || code || ':staff')::uuid,
       hospital_id, 'Tiếp nhận demo ' || city, 'STAFF', 'ACTIVE'
FROM carepath_demo_links
ON CONFLICT DO NOTHING;

INSERT INTO hospital_wallet (id, hospital_id, balance, currency, status, version, created_at, updated_at)
SELECT md5('carepath-demo:wallet:' || h.code)::uuid,
       h.hospital_id, 0, 'VND', 'ACTIVE', 0, LOCALTIMESTAMP, LOCALTIMESTAMP
FROM carepath_demo_links h
ON CONFLICT DO NOTHING;

INSERT INTO doctor (id, full_name, license_no, status, created_at)
SELECT doctor_id, doctor_name, 'CC-' || code, 'ACTIVE', LOCALTIMESTAMP
FROM carepath_demo_links
ON CONFLICT DO NOTHING;

INSERT INTO doctor_hospital (doctor_id, hospital_id, status)
SELECT doctor_id, hospital_id, 'ACTIVE'
FROM carepath_demo_links
ON CONFLICT DO NOTHING;

INSERT INTO doctor_service (doctor_id, hospital_id, service_id)
SELECT h.doctor_id, h.hospital_id, s.id
FROM carepath_demo_links h
JOIN service s ON s.hospital_id = h.hospital_id AND s.code = 'KHAM-NOI'
ON CONFLICT DO NOTHING;

INSERT INTO doctor_schedule (id, doctor_id, hospital_id, department_id, schedule_date,
                             shift, start_time, end_time, status)
SELECT h.schedule_id, h.doctor_id, h.hospital_id, d.id, h.demo_date,
       'MORNING', TIME '08:00', TIME '11:00', 'ACTIVE'
FROM carepath_demo_links h
JOIN department d ON d.hospital_id = h.hospital_id AND d.code = 'NOI'
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE carepath_demo_windows ON COMMIT DROP AS
SELECT md5('carepath-demo:window:' || h.code || ':' || s.code || ':' || h.demo_date)::uuid AS id,
       h.hospital_id, s.department_id, s.id AS service_id, ds.doctor_id, ds.id AS schedule_id,
       h.demo_date, h.demo_date + TIME '08:30' AS start_time, h.demo_date + TIME '09:00' AS end_time
FROM carepath_demo_links h
JOIN service s ON s.hospital_id = h.hospital_id AND s.code IN ('KHAM-NOI', 'SIEU-AM')
LEFT JOIN doctor_schedule ds ON ds.id = h.schedule_id AND s.code = 'KHAM-NOI'
WHERE s.code = 'SIEU-AM' OR ds.id IS NOT NULL;

INSERT INTO reception_window (id, hospital_id, department_id, service_id, doctor_id, schedule_id,
                              window_date, start_time, end_time, capacity, overbooking_limit,
                              status, created_at, updated_at)
SELECT id, hospital_id, department_id, service_id, doctor_id, schedule_id,
       demo_date, start_time, end_time, 10, 0, 'OPEN', LOCALTIMESTAMP, LOCALTIMESTAMP
FROM carepath_demo_windows
ON CONFLICT DO NOTHING;

INSERT INTO capacity_counter (window_id, booked_count, version)
SELECT w.id, 0, 0
FROM carepath_demo_windows demo
JOIN reception_window w ON w.id = demo.id
ON CONFLICT DO NOTHING;

COMMIT;
