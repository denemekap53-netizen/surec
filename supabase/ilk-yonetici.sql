-- İlk yöneticiyi oluşturur; superadmin zaten varsa şifresini değiştirir.
-- Şifreyi Supabase SQL Editor'de yazıp çalıştırın. Şifre yazılı halini GitHub'a YÜKLEMEYİN.
do $$
declare
  v_sifre text := 'BURAYA_SIFRE_YAZIN';
begin
  if v_sifre = 'BURAYA_' || 'SIFRE_YAZIN' or length(v_sifre) < 10 then
    raise exception 'Önce v_sifre değerine en az 10 karakterlik bir şifre yazın.';
  end if;
  update public.profiles set password = v_sifre, is_active = true where role = 'super' and username = 'superadmin';
  if not found then
    insert into public.profiles (id, role, username, full_name, password, il, is_active)
    values (gen_random_uuid(), 'super', 'superadmin', 'Sistem Yöneticisi', v_sifre, 'Rize', true);
  end if;
end $$;
