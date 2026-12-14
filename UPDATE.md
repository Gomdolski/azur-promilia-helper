# 업데이트 순서

게임 업데이트(보통 목요일)나 새 이벤트 공지가 있을 때 아래를 확인하고, 바뀐 게 있을 때만 올려요.

## 1. 바뀐 게 있는지 확인

| 확인할 것 | 어디서 | 고칠 파일 |
|---|---|---|
| 게임 데이터 (새 캐릭터·키보, 과제, 유적 시즌) | `node build/import-datamine.js` (X-Zero-L/AzurPromiliaData가 갱신됐을 때) | `build/src/game.json` |
| 지도 위치·탐색 목표 | `node build/import-map.js` (게임 데이터가 갱신됐을 때, `import-datamine.js` 다음에) | `maps/data.json` |
| 지도 그림 자체가 바뀜 (새 지역) | `node build/import-map.js --tiles` (python3 + Pillow 필요) | `maps/<지도>/` 타일 |
| 지역 한국어 이름 | 공식 표기가 나오면 | `build/names_ko.json`의 `regions` |
| 새 캐릭터 한국어 이름 | 넥슨 공지, 인벤 게시판 | `build/names_ko.json`의 `chars` |
| 새 키보 한국어 이름 | 나무위키 키보 문서 (도감 순서) | `build/names_ko.json`의 `kibo_order` |
| 픽업·이벤트 일정, 보상 | 공식 홈페이지 공지, 인벤 [소식] 글 | `build/events.json` |
| 쿠폰 | 공식 공지·SNS (모두가 쓸 수 있는 것만) | `build/coupons.json` |
| 티어 | game8 최강 랭킹, 국내 커뮤니티 | `build/tier.json` |
| 파티 | game8 최강 파티, 인벤 | `build/parties.json` |
| 캐릭터별 추천 키보 | 인벤 캐릭터별 키보 추천 | `build/char_kibo.json` |
| 숙제 항목 | game8 일과 정리 | `build/checklist.json` |
| 초보 가이드 | 인벤 [정보] 글 | `build/guide.json` |

`import-datamine.js`가 ‘키보 이름 어긋남’을 출력하면 나무위키 순서와 게임 도감 순서가 달라진 거예요. `names_ko.json`의 `kibo_order`를 고쳐요.

조사는 OpenCode(`opencode2 run "..."`)나 Command Code(`command-code -p "..."`)에 먼저 맡기고, 둘 다 안 되면 Claude 서브 에이전트(Sonnet)를 써요.

## 1-1. 이번 주 소식 쓰기

`build/weekly.json`을 새로 써요. ‘오늘’ 탭 맨 위 상자에 나와요.

- `at`: 오늘 날짜, `title`: 예) "12월 셋째 주"
- `game`: 게임 쪽 중요한 변화 1~3줄
- `helper`: 도우미에 반영한 것 1~3줄

## 2. 만들고 확인하기

```bash
node build/build.js --note "이번에 바뀐 점 한 줄"
```

- 연결 안 되는 캐릭터 ID나 키보 이름이 있으면 빌드가 멈추고 목록을 보여줘요.
- `node build/serve.js "$PWD" 8791`로 띄워서 탭마다 콘솔 에러가 없는지 확인해요.
- 빌드하면 구글 드라이브(jeeu11200) `내 드라이브/Private Files/아주르 프로밀리아 도우미`에 이 폴더 사본(.git·내려받은 원본 표 제외)도 같이 갱신돼요. 빌드 없이 사본만 맞추려면 `node build/build.js --drive-only`.
- 바뀐 게 없으면 빌드하지 말고 끝내요 (빌드하면 버전이 바뀌어서 열어 둔 사람에게 새로고침 안내가 떠요).

## 3. 올리기

```bash
git add -A
git commit -m "업데이트: ..."
git push
```

몇 분 뒤 https://gomdolski.github.io/azur-promilia-helper/version.json 의 `v`가 새 버전인지 확인해요.
