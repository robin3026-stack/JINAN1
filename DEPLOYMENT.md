# DEPLOYMENT.md

## 저장소와 브랜치
- GitHub 저장소: `https://github.com/robin3026-stack/JINAN1.git`
- 로컬 원격 이름 `origin`은 위 HTTPS 저장소를 가리킨다.
- `main`은 운영 안정 버전, `develop`은 후속 개발 버전이다. 미배포 변경은 `develop`에 커밋하고 push한다.

## 인증
- Git 원격은 HTTPS URL을 사용한다. push 시 이 PC에 구성된 Git Credential Manager 등 Git의 기존 인증 자격 증명을 사용한다.
- 토큰, 비밀번호 등 인증정보를 저장소나 문서에 기록하지 않는다.

## 빌드 및 배포
- 별도 빌드 과정 없이 저장소 루트의 `index.html`, `sw.js`, `raforever.css`, 음원 파일을 제공하는 정적 사이트다.
- 음원은 `sw.js`의 Service Worker(Cache Storage)로 재생 시 기기에 캐시된다. 기존과 **동일한 파일명**으로 음원을 교체할 때는 `sw.js`의 `AUDIO_CACHE` 버전(예: `v1` → `v2`)을 함께 올려 사용자 기기 캐시가 갱신되게 한다.
- GitHub Pages 운영 주소: `https://robin3026-stack.github.io/JINAN1/`
- Pages는 `main`의 저장소 루트에서 제공된다. 운영 배포가 요청되면 변경을 검증하고 `develop`의 내용을 `main`에 반영해 push한 뒤 Pages 반영을 확인한다.
- 개발 변경은 `develop`에 push해 보존한다. `develop` push만으로 운영 배포를 요청한 것으로 간주하지 않는다.

## Cloudflare Workers + R2 (cloudflare-r2 브랜치)
- 전용 Worker: `jinan1` (`src/worker.js`, `wrangler.jsonc`)
- 전용 R2 버킷: `jinan1-data` (정적 파일 및 음원 16곡 저장, `Memory-Album` 리소스와 분리)
- Cloudflare 운영 주소: `https://jinan1.giyufe.workers.dev/`
- 기존 NFC/GitHub Pages 주소(`https://robin3026-stack.github.io/JINAN1/`)에서 Cloudflare 주소로 자동 이동시키려면, 전환 시점에 `main`의 `index.html`을 `meta refresh` + `location.replace('https://jinan1.giyufe.workers.dev/')` 리다이렉트 페이지로 교체하면 된다.
