# 동기화(Supabase) 설정

1. Supabase 프로젝트 생성 (리전: Northeast Asia - Seoul)
2. SQL Editor에서 `migrations/0001_sync.sql` 실행
3. Authentication → URL Configuration
   - Site URL: 배포 주소 (예: https://starfinder-xxx.vercel.app)
   - Redirect URLs: 배포 주소, `http://localhost:5173`, `http://localhost:4173`
4. Authentication → Providers → Kakao: REST API 키(Client ID)와 Client Secret 입력
   - 카카오 개발자 콘솔 Redirect URI: `https://<프로젝트>.supabase.co/auth/v1/callback`
5. Vercel 환경변수 (Production/Preview/Development)
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable(anon) 키
   - (선택) `VITE_AUTH_PROVIDERS` = `kakao,email` 기본값. 구글을 켜면 `kakao,google,email`

환경변수가 없으면 앱은 로그인·동기화 없이 기기 저장만으로 동작합니다.
이메일 로그인은 Supabase 기본 메일 서버로는 프로젝트 팀원 주소에만 발송되므로, 일반 사용자에게 열려면 커스텀 SMTP가 필요합니다.
