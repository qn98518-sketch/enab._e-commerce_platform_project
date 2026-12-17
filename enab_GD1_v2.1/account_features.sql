BEGIN;
GRANT SELECT ON enab.account,enab.address,enab.payment_method,enab.notification_preference,enab.consent,enab.content TO enab_app;
GRANT UPDATE(display_name,preferences,updated_at) ON enab.account TO enab_app;
GRANT INSERT,UPDATE,DELETE ON enab.address TO enab_app;
GRANT UPDATE(is_default,removed_at) ON enab.payment_method TO enab_app;
GRANT INSERT,UPDATE ON enab.notification_preference TO enab_app;
GRANT INSERT ON enab.consent,enab.audit_event TO enab_app;
INSERT INTO enab.content(kind,slug,version,title,body,published_at)
VALUES('policy','account-marketing-consent',1,'Đồng ý nhận thông tin ưu đãi',
'Tôi đồng ý nhận thông tin ưu đãi và bộ sưu tập qua những kênh tôi đã bật. Tôi có thể tắt từng kênh hoặc rút lại lựa chọn trong cài đặt tài khoản. Thông báo bảo mật thiết yếu được xử lý riêng.',now())
ON CONFLICT(kind,slug,version) DO NOTHING;
CREATE OR REPLACE FUNCTION enab.can_send_account_notification(p_user uuid,p_topic text,p_channel text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,enab AS $$
 SELECT EXISTS(SELECT FROM enab.account a WHERE a.id=p_user AND a.status='active')
 AND p_channel IN ('in_app','email') AND CASE
 WHEN p_topic='security' THEN true
 WHEN p_topic='orders' THEN coalesce((SELECT n.enabled FROM enab.notification_preference n WHERE n.user_id=p_user AND n.topic=p_topic AND n.channel=p_channel),true)
 WHEN p_topic='marketing' THEN coalesce((SELECT n.enabled FROM enab.notification_preference n WHERE n.user_id=p_user AND n.topic=p_topic AND n.channel=p_channel),false)
 AND coalesce((SELECT c.accepted AND c.content_id=(SELECT id FROM enab.content WHERE kind='policy' AND slug='account-marketing-consent' AND published_at<=now() AND (ends_at IS NULL OR ends_at>now()) ORDER BY version DESC LIMIT 1) FROM enab.consent c JOIN enab.content d ON d.id=c.content_id WHERE c.user_id=p_user AND d.slug='account-marketing-consent' ORDER BY c.recorded_at DESC,c.id DESC LIMIT 1),false)
 ELSE false END
$$;
REVOKE ALL ON FUNCTION enab.can_send_account_notification(uuid,text,text) FROM PUBLIC;
DO $$ DECLARE browser_role text; BEGIN
 FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS(SELECT FROM pg_roles WHERE rolname=browser_role) THEN
   EXECUTE format('REVOKE ALL ON FUNCTION enab.can_send_account_notification(uuid,text,text) FROM %I',browser_role);
  END IF;
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION enab.can_send_account_notification(uuid,text,text) TO enab_app;
COMMIT;
