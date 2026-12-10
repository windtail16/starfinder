/* 지구본 셰이더 (GLSL 문자열) */

/** 지구: 낮 사진·밤 불빛(고해상도 조각)·광해 지도를 모드에 따라 섞고, 해 방향으로 밤낮 경계 */
export const EARTH_FRAG = `uniform sampler2D dayTex; uniform sampler2D nightTex; uniform sampler2D nightHi; uniform vec4 hiRect; uniform vec3 sunDir; uniform float mode; uniform sampler2D lpWorld; uniform sampler2D lpEA; uniform float lpOn; uniform float lpAlpha;
varying vec2 vUv; varying vec3 vN; varying vec3 vNV; varying vec3 vV;
vec2 hiUv(){ return vec2((vUv.x - hiRect.x) / (hiRect.z - hiRect.x), (vUv.y - hiRect.y) / (hiRect.w - hiRect.y)); }
bool inHi(){ return vUv.x > hiRect.x && vUv.x < hiRect.z && vUv.y > hiRect.y && vUv.y < hiRect.w; }
void main(){
  vec3 dayC = texture2D(dayTex, vUv).rgb;
  float rim = pow(1.0 - max(dot(normalize(vNV), normalize(vV)), 0.0), 3.0);
  if (mode > 1.5) {
    // 위성 사진(원래 밝기) 위에 광해 색을 반투명으로 겹침. 진하기는 lpAlpha
    float shade = 0.82 + 0.25 * max(dot(normalize(vNV), normalize(vV)), 0.0);
    float g = dot(dayC, vec3(0.3, 0.55, 0.15));
    vec3 base = mix(vec3(g), dayC, 1.0 - lpAlpha * 0.45) * shade * (1.0 - lpAlpha * 0.35);
    vec4 c = vec4(0.0);
    if (lpOn > 0.5) c = inHi() ? texture2D(lpEA, hiUv()) : texture2D(lpWorld, vUv);
    float a = clamp(c.a * (0.25 + lpAlpha * 0.85), 0.0, 1.0);
    gl_FragColor = vec4(mix(base, c.rgb, a) + vec3(0.25, 0.45, 0.9) * rim * 0.4, 1.0); return;
  }
  if (mode < 0.5) {
    float shade = 0.82 + 0.25 * max(dot(normalize(vNV), normalize(vV)), 0.0);
    gl_FragColor = vec4(dayC * shade + vec3(0.25, 0.45, 0.9) * rim * 0.5, 1.0); return;
  }
  vec3 night = texture2D(nightTex, vUv).rgb;
  if (inHi()) {
    // 고해상도 동아시아 영역은 가장자리 약 1.5°에서 세계 지도와 부드럽게 섞음
    float e = min(min(vUv.x - hiRect.x, hiRect.z - vUv.x) * 360.0, min(vUv.y - hiRect.y, hiRect.w - vUv.y) * 180.0);
    night = mix(night, texture2D(nightHi, hiUv()).rgb, smoothstep(0.0, 1.5, e));
  }
  // 지구 전체를 밤으로: 해 위치와 상관없이 모든 대륙의 불빛을 보여줌 (지형은 아주 옅게)
  night = pow(night, vec3(1.3)) * vec3(1.7, 1.4, 1.0) + dayC * 0.10 + vec3(0.004, 0.008, 0.02);
  gl_FragColor = vec4(night + vec3(0.25, 0.45, 0.9) * rim * 0.2, 1.0);
}`;

export const EARTH_VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vNV; varying vec3 vV; void main(){ vUv=uv; vN=normalize(normal); vNV=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';

// 은하수 사진(은하 좌표)을 적도 좌표 방향에 맞춰 그림
export const MW_FRAG = `uniform sampler2D map; varying vec3 vP;
void main(){
  vec3 n = normalize(vP);
  float dec = asin(clamp(n.y, -1.0, 1.0));
  float ra = atan(n.z, -n.x) - 3.14159265;
  vec3 e = vec3(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec));
  vec3 g = vec3(dot(vec3(-0.0548755604, -0.8734370902, -0.4838350155), e), dot(vec3(0.4941094279, -0.4448296300, 0.7469822445), e), dot(vec3(-0.8676661490, -0.1980763734, 0.4559837762), e));
  float l = atan(g.y, g.x), b = asin(clamp(g.z, -1.0, 1.0));
  gl_FragColor = vec4(texture2D(map, vec2(fract(0.5 - l / 6.2831853), 0.5 - b / 3.14159265)).rgb, 1.0);
}`;

/** 달: 사진에 해 방향 명암. 어두운 면은 지구빛으로 희미하게, 둘레엔 은은한 테두리 → 그믐에도 원이 보임 */
export const MOON_VERT = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export const MOON_FRAG = `uniform sampler2D tex; uniform vec3 sunDir; uniform float op; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 c = texture2D(tex, vUv).rgb; vec3 n = normalize(vN); float d = dot(n, normalize(sunDir));
          float lit = smoothstep(-0.03, 0.12, d) * (0.55 + 0.6 * max(d, 0.0));
          float rim = pow(1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0), 2.5);
          vec3 col = c * (lit * 1.45 + 0.16) + vec3(0.55, 0.62, 0.8) * rim * 0.35;
          gl_FragColor = vec4(min(col, vec3(1.0)), op); }`;
