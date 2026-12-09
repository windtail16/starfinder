// astronomy-engine의 esm 폴더에 "type":"module" 표시가 없어 Node(서버 함수)가 못 읽음 → 설치 뒤 표시를 붙임
import { writeFileSync, existsSync } from 'node:fs';
const dir = 'node_modules/astronomy-engine/esm';
if (existsSync(dir)) writeFileSync(`${dir}/package.json`, '{"type":"module"}\n');
