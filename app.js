const SUPABASE_URL = "https://irxsgvqazsqxsmpylhoy.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nsg85bJVjJjWcZNmgF7y3Q_x7_3YZYU";
const ADMIN_EMAIL = "admin@mahjong.local";
const REQUIRED_TOTAL_SCORE = 100000;
const FIXED_PLAYER_NAMES = [
  "雛呑ちの",
  "日菜むい",
  "ひょ",
  "湊羽冷",
  "小湊/Kominato",
  "あおいしもん",
  "のりごはん",
  "skydoll_fox",
  "氷乃ハコ@VPL",
  "りべすと",
  "悠たろー",
  "さやの",
  "藤本GJ",
  "想幻",
  "一期一会@新人vtuber",
  "ガル",
  "咲夜@TAKAHIRO _VT",
  "天然芝w",
  "ちぃーちぃー",
  "紫乃",
  "もちこ",
  "泡沫つなぐ",
  "タカ",
  "すどー",
  "ぴぴ",
  "なぽ",
  "石津浜",
  "さめ",
  "黒猫",
  "あはれ",
  "茶慈 庵 @ぶれーめん",
  "るー",
  "爆運ひよこちゃん",
  "Funya(Shalon)",
  "もょもと",
  "そうまっち",
  "阪奈急行",
  "たいしょ～",
  "ミホノブルゾン",
  "Dappichan",
  "らたきち",
  "シレン",
  "takeru",
  "にゆい",
];
const FIXED_SETTINGS = {
  tournamentName: "麻雀大会",
  startScore: 25000,
  returnScore: 30000,
  uma: [50, 10, -10, -30],
};
const DEFAULT_TEAM_SETTINGS = {
  enabled: false,
  teamAName: "チーム1",
  teamBName: "チーム2",
  rankingPublic: true,
  eventStartedAt: null,
};
const defaultState = {
  settings: FIXED_SETTINGS,
  teamSettings: DEFAULT_TEAM_SETTINGS,
  players: FIXED_PLAYER_NAMES.map((name, index) => ({
    id: `fixed-player-${index + 1}`,
    name,
  })),
  matches: [],
};

let state = structuredClone(defaultState);
let activeView = "input";
let activeScheduleRound = 1;
let selectedSchedulePlayer = "";
let editingMatchId = null;
let isAdminSession = false;
let remoteSettingsLoaded = false;
let playerNamesById = new Map(state.players.map((player) => [player.id, player.name]));
let eventSchedule = window.EVENT_SCHEDULE?.rounds || [];
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const els = {
  viewTabs: document.querySelector(".view-tabs"),
  inputTab: document.querySelector("#inputTab"),
  scheduleTab: document.querySelector("#scheduleTab"),
  teamTab: document.querySelector("#teamTab"),
  rankingTab: document.querySelector("#rankingTab"),
  inputPage: document.querySelector("#inputPage"),
  schedulePage: document.querySelector("#schedulePage"),
  teamPage: document.querySelector("#teamPage"),
  rankingPage: document.querySelector("#rankingPage"),
  scoreEntryPanel: document.querySelector("#scoreEntryPanel"),
  playerList: document.querySelector("#playerList"),
  playerCount: document.querySelector("#playerCount"),
  scheduleRoundTabs: document.querySelector("#scheduleRoundTabs"),
  scheduleRoundLabel: document.querySelector("#scheduleRoundLabel"),
  schedulePlayerSelect: document.querySelector("#schedulePlayerSelect"),
  playerScheduleSummary: document.querySelector("#playerScheduleSummary"),
  scheduleList: document.querySelector("#scheduleList"),
  teamRoster: document.querySelector("#teamRoster"),
  teamRosterCount: document.querySelector("#teamRosterCount"),
  matchForm: document.querySelector("#matchForm"),
  tableName: document.querySelector("#tableName"),
  roundNumber: document.querySelector("#roundNumber"),
  matchCount: document.querySelector("#matchCount"),
  seatRows: document.querySelector("#seatRows"),
  scoreTotal: document.querySelector("#scoreTotal"),
  seatTemplate: document.querySelector("#seatTemplate"),
  standingsBody: document.querySelector("#standingsBody"),
  teamStandingsPanel: document.querySelector("#teamStandingsPanel"),
  teamStandings: document.querySelector("#teamStandings"),
  playerDetailDialog: document.querySelector("#playerDetailDialog"),
  detailPlayerName: document.querySelector("#detailPlayerName"),
  detailStats: document.querySelector("#detailStats"),
  closeDetailButton: document.querySelector("#closeDetailButton"),
  matchHistory: document.querySelector("#matchHistory"),
  saveStatus: document.querySelector("#saveStatus"),
  editNotice: document.querySelector("#editNotice"),
  submitMatchButton: document.querySelector("#submitMatchButton"),
  cancelEditButton: document.querySelector("#cancelEditButton"),
};

function setStatus(text, isError = false) {
  els.saveStatus.textContent = text;
  els.saveStatus.classList.toggle("error", isError);
}

async function loadRemoteState({ keepForm = false } = {}) {
  setStatus("同期中");
  const [
    { data: participants, error: playersError },
    { data: matches, error: matchesError },
    { data: assignments, error: scheduleError },
    { data: teamSettings },
    { data: authData },
  ] = await Promise.all([
    db.from("participants").select("*").order("created_at", { ascending: true }),
    db
      .from("matches")
      .select("id,created_at,table_name,round_number,scores(participant_id,score)")
      .order("created_at", { ascending: true }),
    db
      .from("schedule_assignments")
      .select("round_number,table_name,seat_number,participant_id")
      .order("round_number", { ascending: true })
      .order("table_name", { ascending: true })
      .order("seat_number", { ascending: true }),
    db.from("tournament_settings").select("*").eq("id", 1).maybeSingle(),
    db.auth.getSession(),
  ]);

  if (playersError || matchesError) {
    console.error(playersError || matchesError);
    setStatus("接続エラー", true);
    return;
  }

  playerNamesById = new Map((participants || []).map((player) => [player.id, player.name]));
  isAdminSession = authData?.session?.user?.email === ADMIN_EMAIL;
  remoteSettingsLoaded = true;
  const activeParticipantIds = new Set(
    (participants || []).filter((player) => player.active !== false).map((player) => player.id),
  );
  if (
    !scheduleError &&
    assignments?.length &&
    assignments.every((assignment) => activeParticipantIds.has(assignment.participant_id))
  ) {
    eventSchedule = assignmentsToSchedule(assignments);
  } else {
    eventSchedule = [];
  }
  const rosterHasActiveFlag = (participants || []).some((player) => typeof player.active === "boolean");
  state = {
    settings: structuredClone(FIXED_SETTINGS),
    teamSettings: teamSettings
      ? {
          enabled: Boolean(teamSettings.team_enabled),
          teamAName: teamSettings.team_a_name || "チーム1",
          teamBName: teamSettings.team_b_name || "チーム2",
          rankingPublic: teamSettings.ranking_public !== false,
          eventStartedAt: teamSettings.event_started_at || null,
        }
      : structuredClone(DEFAULT_TEAM_SETTINGS),
    players: (participants || [])
      .filter((player) =>
        rosterHasActiveFlag ? player.active !== false : FIXED_PLAYER_NAMES.includes(player.name),
      )
      .map((player) => ({
        id: player.id,
        name: player.name,
        sortOrder: Number(player.sort_order ?? FIXED_PLAYER_NAMES.indexOf(player.name)),
        teamCode: player.team_code || "",
        isGuest: Boolean(player.is_guest),
      }))
      .sort((a, b) => {
        const aIndex = a.sortOrder < 0 ? Number.MAX_SAFE_INTEGER : a.sortOrder;
        const bIndex = b.sortOrder < 0 ? Number.MAX_SAFE_INTEGER : b.sortOrder;
        return aIndex - bIndex || a.name.localeCompare(b.name, "ja");
      }),
    matches: sortMatches(
      (matches || [])
        .filter(
          (match) =>
            !teamSettings?.event_started_at ||
            new Date(match.created_at).getTime() >= new Date(teamSettings.event_started_at).getTime(),
        )
        .map((match) => ({
          id: match.id,
          tableName: match.table_name || "A",
          roundNumber: Number(match.round_number || 1),
          memo: "",
          createdAt: match.created_at,
          seats: (match.scores || []).map((score) => ({
            playerId: score.participant_id,
            score: Number(score.score),
          })),
        })),
    ),
  };

  renderAll({ keepForm });
  setStatus("");
}

function assignmentsToSchedule(assignments) {
  const rounds = [];
  assignments.forEach((assignment) => {
    const roundIndex = Number(assignment.round_number) - 1;
    if (!rounds[roundIndex]) rounds[roundIndex] = {};
    if (!rounds[roundIndex][assignment.table_name]) rounds[roundIndex][assignment.table_name] = [];
    rounds[roundIndex][assignment.table_name][Number(assignment.seat_number) - 1] =
      playerNamesById.get(assignment.participant_id) || "不明";
  });
  return rounds;
}

function scheduleTableNames() {
  const names = new Set(eventSchedule.flatMap((round) => Object.keys(round || {})));
  const tableCount = Math.max(1, Math.ceil(state.players.length / 4));
  return names.size
    ? [...names].sort((a, b) => a.localeCompare(b, "en"))
    : "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, tableCount).split("");
}

function playerNameById(id) {
  return playerNamesById.get(id) || "不明";
}

function teamCodeById(id) {
  return state.teamSettings?.enabled ? state.players.find((player) => player.id === id)?.teamCode || "" : "";
}

function teamCodeByName(name) {
  return state.teamSettings?.enabled ? state.players.find((player) => player.name === name)?.teamCode || "" : "";
}

function teamClass(code) {
  return code === "A" ? "team-a" : code === "B" ? "team-b" : "";
}

function formatPoint(value) {
  return `${value.toFixed(1)} pt`;
}

function scoreToPoint(score, rankPoint) {
  const base = (Number(score) - Number(state.settings.returnScore)) / 1000;
  return base + Number(rankPoint || 0);
}

function rankSeats(seats) {
  const sorted = [...seats].sort((a, b) => Number(b.score) - Number(a.score));
  const ranked = [];
  let index = 0;

  while (index < sorted.length) {
    const sameScoreSeats = sorted.filter((seat) => Number(seat.score) === Number(sorted[index].score));
    const rank = index + 1;
    const rankPoints = state.settings.uma.slice(index, index + sameScoreSeats.length);
    const sharedRankPoint = rankPoints.reduce((sum, point) => sum + Number(point), 0) / sameScoreSeats.length;
    sameScoreSeats.forEach((seat) => {
      ranked.push({
        ...seat,
        rank,
        rankEnd: index + sameScoreSeats.length,
        rankLabel: `${rank}位${sameScoreSeats.length > 1 ? "タイ" : ""}`,
        point: scoreToPoint(seat.score, sharedRankPoint),
      });
    });
    index += sameScoreSeats.length;
  }

  return ranked;
}

function sortMatches(matches) {
  return [...matches].sort(
    (a, b) =>
      Number(a.roundNumber || 1) - Number(b.roundNumber || 1) ||
      String(a.tableName || "A").localeCompare(String(b.tableName || "A"), "en") ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

function aggregateStandings() {
  const rows = state.players.map((player) => ({
    id: player.id,
    name: player.name,
    teamCode: player.teamCode,
    games: 0,
    total: 0,
    rawScore: 0,
    rankTotal: 0,
    rankCounts: [0, 0, 0, 0],
  }));

  const rowById = new Map(rows.map((row) => [row.id, row]));
  state.matches.forEach((match) => {
    rankSeats(match.seats).forEach((seat) => {
      const row = rowById.get(seat.playerId);
      if (!row) return;
      row.games += 1;
      row.total += seat.point;
      row.rawScore += Number(seat.score);
      row.rankTotal += seat.rank;
      row.rankCounts[Math.min(seat.rank, 4) - 1] += 1;
    });
  });

  return rows.sort((a, b) => b.total - a.total || b.rawScore - a.rawScore || a.name.localeCompare(b.name, "ja"));
}

function renderSettings() {
  state.settings = structuredClone(FIXED_SETTINGS);
}

function renderPlayers() {
  els.playerCount.textContent = `${state.players.length}人`;
  els.playerList.innerHTML = "";

  if (state.players.length === 0) {
    els.playerList.innerHTML = '<p class="empty-state">選手が登録されていません。</p>';
    return;
  }

  state.players.forEach((player) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    const code = teamCodeById(player.id);
    if (code) chip.classList.add(teamClass(code));
    chip.textContent = player.name;
    els.playerList.append(chip);
  });
}

function renderSchedule() {
  const currentSelection = els.schedulePlayerSelect.value;
  els.schedulePlayerSelect.innerHTML = '<option value="">選手を選択</option>';
  state.players.forEach(({ name }) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    els.schedulePlayerSelect.append(option);
  });
  els.schedulePlayerSelect.value = currentSelection || selectedSchedulePlayer;
  selectedSchedulePlayer = els.schedulePlayerSelect.value;

  els.playerScheduleSummary.innerHTML = "";
  els.playerScheduleSummary.hidden = !selectedSchedulePlayer;
  if (selectedSchedulePlayer) {
    const heading = document.createElement("strong");
    heading.className = "player-schedule-name";
    heading.textContent = selectedSchedulePlayer;
    els.playerScheduleSummary.append(heading);

    const rounds = document.createElement("div");
    rounds.className = "player-schedule-rounds";
    eventSchedule.forEach((roundSchedule, roundIndex) => {
      const tableName = Object.entries(roundSchedule).find(([, names]) =>
        names.includes(selectedSchedulePlayer),
      )?.[0];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "player-schedule-round";
      button.classList.toggle("active", roundIndex + 1 === activeScheduleRound);
      button.innerHTML = `<span>${roundIndex + 1}回戦</span><strong>${tableName ? `${tableName}卓` : "-"}</strong>`;
      button.addEventListener("click", () => {
        activeScheduleRound = roundIndex + 1;
        renderSchedule();
      });
      rounds.append(button);
    });
    els.playerScheduleSummary.append(rounds);
  }

  els.scheduleRoundLabel.textContent = `${activeScheduleRound}回戦`;
  els.scheduleRoundTabs.innerHTML = "";
  const roundCount = Math.max(eventSchedule.length, 1);
  for (let round = 1; round <= roundCount; round += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "schedule-round-button";
    button.textContent = `${round}回戦`;
    button.classList.toggle("active", round === activeScheduleRound);
    button.setAttribute("aria-pressed", String(round === activeScheduleRound));
    button.addEventListener("click", () => {
      activeScheduleRound = round;
      renderSchedule();
    });
    els.scheduleRoundTabs.append(button);
  }

  els.scheduleList.innerHTML = "";
  const roundSchedule = eventSchedule[activeScheduleRound - 1] || {};
  scheduleTableNames().forEach((tableName) => {
    const row = document.createElement("div");
    row.className = "schedule-row";
    if (!state.teamSettings.enabled && (tableName === "E" || tableName === "J")) {
      row.classList.add("guest-table");
    }

    const label = document.createElement("strong");
    label.className = "schedule-table-name";
    label.textContent = `${tableName}卓`;
    row.append(label);

    const members = document.createElement("div");
    members.className = "schedule-members";
    (roundSchedule[tableName] || []).forEach((name) => {
      const member = document.createElement("span");
      member.className = "schedule-member";
      member.textContent = name;
      const code = teamCodeByName(name);
      if (code) member.classList.add(teamClass(code));
      if (!state.teamSettings.enabled && (name === "雛呑ちの" || name === "日菜むい")) {
        member.classList.add("guest-name");
      }
      if (name === selectedSchedulePlayer) member.classList.add("selected-player");
      members.append(member);
    });
    row.append(members);
    els.scheduleList.append(row);
  });
}

function renderSeats() {
  els.seatRows.innerHTML = "";
  for (let index = 0; index < 4; index += 1) {
    const row = els.seatTemplate.content.firstElementChild.cloneNode(true);
    const select = row.querySelector(".seat-player");
    select.innerHTML = '<option value="">選手を選択</option>';
    state.players.forEach((player) => {
      const option = document.createElement("option");
      option.value = player.id;
      option.textContent = player.name;
      select.append(option);
    });
    row.querySelector(".seat-score").addEventListener("input", updateSeatPreview);
    select.addEventListener("change", () => {
      updateSeatOptions();
      updateSeatPreview();
    });
    els.seatRows.append(row);
  }
  applyScheduledPlayers();
  updateSeatOptions();
  updateSeatPreview();
}

function applyScheduledPlayers() {
  const tableName = els.tableName.value;
  const roundIndex = Number(els.roundNumber.value) - 1;
  const scheduledNames = eventSchedule[roundIndex]?.[tableName];
  if (!Array.isArray(scheduledNames) || scheduledNames.length !== 4) return;

  const rows = [...document.querySelectorAll(".seat-row")];
  scheduledNames.forEach((name, index) => {
    const player = state.players.find((entry) => entry.name === name);
    const select = rows[index]?.querySelector(".seat-player");
    if (player && select) select.value = player.id;
  });
  updateSeatOptions();
  updateSeatPreview();
}

function setSeatForm(match = null) {
  els.tableName.value = match?.tableName || "A";
  els.roundNumber.value = String(match?.roundNumber || 1);
  const rows = [...document.querySelectorAll(".seat-row")];
  rows.forEach((row, index) => {
    const seat = match?.seats[index];
    row.querySelector(".seat-player").value = seat?.playerId || "";
    row.querySelector(".seat-score").value = seat?.score ?? "";
  });
  updateMatchMetaOptions();
  if (!match) applyScheduledPlayers();
  updateSeatOptions();
  updateSeatPreview();
}

function updateSeatOptions() {
  const selects = [...document.querySelectorAll(".seat-player")];
  const selectedIds = selects.map((select) => select.value).filter(Boolean);
  selects.forEach((select) => {
    [...select.options].forEach((option) => {
      option.disabled = Boolean(option.value) && option.value !== select.value && selectedIds.includes(option.value);
    });
  });
}

function matchRoundCount() {
  if (eventSchedule.length) return eventSchedule.length;
  return Math.max(1, ...state.matches.map((match) => Number(match.roundNumber || 1)));
}

function renderMatchMetaOptions() {
  els.tableName.innerHTML = "";
  scheduleTableNames().forEach((table) => {
    const option = document.createElement("option");
    option.value = table;
    option.textContent = `${table}卓`;
    els.tableName.append(option);
  });

  els.roundNumber.innerHTML = "";
  const roundCount = matchRoundCount();
  for (let round = 1; round <= roundCount; round += 1) {
    const option = document.createElement("option");
    option.value = String(round);
    option.textContent = `${round}回戦`;
    els.roundNumber.append(option);
  }
  updateMatchMetaOptions();
}

function updateMatchMetaOptions() {
  const usedCombos = new Set(
    state.matches
      .filter((match) => match.id !== editingMatchId)
      .map((match) => `${match.tableName || "A"}-${Number(match.roundNumber || 1)}`),
  );
  let currentTable = els.tableName.value || "A";
  let currentRound = Number(els.roundNumber.value || 1);

  if (usedCombos.has(`${currentTable}-${currentRound}`)) {
    const nextCombo = findFirstOpenCombo(usedCombos);
    if (nextCombo) {
      els.tableName.value = nextCombo.tableName;
      els.roundNumber.value = String(nextCombo.roundNumber);
      currentTable = nextCombo.tableName;
      currentRound = nextCombo.roundNumber;
    }
  }

  [...els.tableName.options].forEach((option) => {
    option.disabled = usedCombos.has(`${option.value}-${currentRound}`);
  });
  [...els.roundNumber.options].forEach((option) => {
    option.disabled = usedCombos.has(`${currentTable}-${Number(option.value)}`);
  });
}

function handleMatchMetaChange() {
  updateMatchMetaOptions();
  applyScheduledPlayers();
}

function findFirstOpenCombo(usedCombos) {
  const tables = scheduleTableNames();
  const roundCount = matchRoundCount();
  for (let round = 1; round <= roundCount; round += 1) {
    for (const tableName of tables) {
      if (!usedCombos.has(`${tableName}-${round}`)) {
        return { tableName, roundNumber: round };
      }
    }
  }
  return null;
}

function setEditingMatch(matchId) {
  const match = state.matches.find((entry) => entry.id === matchId);
  if (!match) return;
  editingMatchId = matchId;
  setView("input");
  setSeatForm(match);
  renderEditState();
  els.scoreEntryPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearEditingMatch() {
  editingMatchId = null;
  els.matchForm.reset();
  setSeatForm();
  renderEditState();
}

function renderEditState() {
  const editing = Boolean(editingMatchId);
  els.editNotice.hidden = !editing;
  els.cancelEditButton.hidden = !editing;
  els.submitMatchButton.textContent = editing ? "修正を保存" : "スコアを登録";
}

function renderStandings() {
  const rows = aggregateStandings();
  els.standingsBody.innerHTML = "";

  if (rows.length === 0) {
    els.standingsBody.innerHTML = '<tr><td colspan="11">まだ集計対象がありません。</td></tr>';
    return;
  }

  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    const average = row.games ? row.total / row.games : 0;
    const averageRank = row.games ? row.rankTotal / row.games : 0;
    const rawAverage = row.games ? row.rawScore / row.games : 0;
    tr.className = "standing-row";
    if (state.teamSettings.enabled && row.teamCode) tr.classList.add(teamClass(row.teamCode));
    tr.tabIndex = 0;
    tr.setAttribute("role", "button");
    tr.setAttribute("aria-label", `${row.name}の個人成績を表示`);
    tr.innerHTML = `
      <td data-label="順位">${index + 1}</td>
      <td data-label="選手">${escapeHtml(row.name)}</td>
      <td data-label="対局数">${row.games}</td>
      <td data-label="合計">${formatPoint(row.total)}</td>
      <td data-label="平均">${formatPoint(average)}</td>
      <td data-label="平均順位">${averageRank ? averageRank.toFixed(2) : "-"}</td>
      <td data-label="1着">${row.rankCounts[0]}</td>
      <td data-label="2着">${row.rankCounts[1]}</td>
      <td data-label="3着">${row.rankCounts[2]}</td>
      <td data-label="4着">${row.rankCounts[3]}</td>
      <td data-label="素点平均">${rawAverage ? Math.round(rawAverage).toLocaleString("ja-JP") : "-"}</td>
    `;
    tr.addEventListener("click", () => openPlayerDetail(row, index + 1, average, averageRank, rawAverage));
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPlayerDetail(row, index + 1, average, averageRank, rawAverage);
      }
    });
    els.standingsBody.append(tr);
  });

  renderTeamStandings(rows);
}

function renderTeamStandings(rows) {
  const enabled = Boolean(state.teamSettings?.enabled);
  els.teamStandingsPanel.hidden = !enabled;
  els.teamStandings.innerHTML = "";
  if (!enabled) return;

  const teams = [
    { code: "A", name: state.teamSettings.teamAName },
    { code: "B", name: state.teamSettings.teamBName },
  ].map((team) => {
    const members = rows.filter((row) => row.teamCode === team.code);
    return {
      ...team,
      members,
      total: members.reduce((sum, member) => sum + member.total, 0),
      games: members.reduce((sum, member) => sum + member.games, 0),
    };
  });

  teams.sort((first, second) => second.total - first.total);
  teams.forEach((team, index) => {
    const item = document.createElement("article");
    item.className = `team-standing ${teamClass(team.code)}`;
    item.innerHTML = `
      <span class="team-standing-rank">${index + 1}</span>
      <div>
        <strong>${escapeHtml(team.name)}</strong>
        <small>${team.members.length ? team.members.map((member) => escapeHtml(member.name)).join("、") : "所属選手なし"}</small>
      </div>
      <div class="team-standing-score">
        <strong>${formatPoint(team.total)}</strong>
        <small>${team.games}対局</small>
      </div>
    `;
    els.teamStandings.append(item);
  });
}

function renderTeamRoster() {
  const enabled = Boolean(state.teamSettings?.enabled);
  els.teamTab.hidden = !enabled;
  els.viewTabs.classList.toggle("team-hidden", !enabled);
  els.teamRoster.innerHTML = "";
  els.teamRosterCount.textContent = `${state.players.length}人`;
  if (!enabled) {
    if (activeView === "team") activeView = "input";
    return;
  }

  [
    { code: "A", name: state.teamSettings.teamAName },
    { code: "B", name: state.teamSettings.teamBName },
  ].forEach((team) => {
    const members = state.players.filter((player) => player.teamCode === team.code);
    const card = document.createElement("article");
    card.className = `team-roster-card ${teamClass(team.code)}`;
    card.innerHTML = `
      <div class="team-roster-card-header">
        <h3>${escapeHtml(team.name)}</h3>
        <span>${members.length}人</span>
      </div>
      <div class="team-member-list">
        ${members.length
          ? members
              .map(
                (member) => `
                  <div class="team-member">
                    <span>${escapeHtml(member.name)}</span>
                    ${member.isGuest ? '<strong class="guest-badge">ゲスト</strong>' : ""}
                  </div>
                `,
              )
              .join("")
          : '<p class="empty-state">所属選手はいません。</p>'}
      </div>
    `;
    els.teamRoster.append(card);
  });
}

function openPlayerDetail(row, standingRank, average, averageRank, rawAverage) {
  els.detailPlayerName.textContent = `${standingRank}位 ${row.name}`;
  els.detailStats.innerHTML = `
    <div><span>合計</span><strong>${formatPoint(row.total)}</strong></div>
    <div><span>対局数</span><strong>${row.games}</strong></div>
    <div><span>平均</span><strong>${formatPoint(average)}</strong></div>
    <div><span>平均順位</span><strong>${averageRank ? averageRank.toFixed(2) : "-"}</strong></div>
    <div><span>1着</span><strong>${row.rankCounts[0]}</strong></div>
    <div><span>2着</span><strong>${row.rankCounts[1]}</strong></div>
    <div><span>3着</span><strong>${row.rankCounts[2]}</strong></div>
    <div><span>4着</span><strong>${row.rankCounts[3]}</strong></div>
    <div><span>素点平均</span><strong>${rawAverage ? Math.round(rawAverage).toLocaleString("ja-JP") : "-"}</strong></div>
  `;
  els.playerDetailDialog.showModal();
}

function renderHistory() {
  els.matchCount.textContent = `${state.matches.length}対局`;
  els.matchHistory.innerHTML = "";

  if (state.matches.length === 0) {
    els.matchHistory.innerHTML = '<p class="empty-state">対局結果を入力すると履歴が表示されます。</p>';
    return;
  }

  sortMatches(state.matches).forEach((match) => {
    const ranked = rankSeats(match.seats);
    const item = document.createElement("article");
    item.className = "history-item";
    const title = `${match.roundNumber || 1}回戦${match.tableName || "A"}卓`;
    item.innerHTML = `
      <div>
        <p class="history-title">${escapeHtml(title || "対局")}</p>
        <div class="history-scores">
          ${ranked
            .map(
              (seat) =>
                `<span class="score-badge ${teamClass(teamCodeById(seat.playerId))}">${seat.rankLabel} ${escapeHtml(playerNameById(seat.playerId))} ${Number(
                  seat.score,
                ).toLocaleString("ja-JP")} / ${formatPoint(seat.point)}</span>`,
            )
            .join("")}
        </div>
      </div>
      <div class="history-actions">
        <button class="ghost-button edit-match-button" type="button">修正</button>
        <button class="icon-button delete-match-button" type="button" aria-label="対局を削除">×</button>
      </div>
    `;
    item.querySelector(".edit-match-button").addEventListener("click", () => setEditingMatch(match.id));
    item.querySelector(".delete-match-button").addEventListener("click", () => {
      if (!confirm(`${title}を削除しますか？`)) return;
      removeMatch(match.id);
    });
    els.matchHistory.append(item);
  });
}

function updateSeatPreview() {
  const rows = [...document.querySelectorAll(".seat-row")];
  const seats = rows.map((row) => ({
    row,
    rawScore: row.querySelector(".seat-score").value,
    score: Number(row.querySelector(".seat-score").value || 0),
  }));

  rankSeats(seats).forEach((seat) => {
    seat.row.querySelector(".seat-preview").textContent = seat.rawScore === "" ? "未入力" : formatPoint(seat.point);
  });
  updateScoreTotal(seats);
}

function updateScoreTotal(seats) {
  const enteredSeats = seats.filter((seat) => seat.rawScore !== "");
  const total = enteredSeats.reduce((sum, seat) => sum + Number(seat.score), 0);
  const complete = enteredSeats.length === 4;
  const valid = complete && total === REQUIRED_TOTAL_SCORE;
  els.scoreTotal.classList.toggle("valid", valid);
  els.scoreTotal.classList.toggle("invalid", complete && !valid);
  els.scoreTotal.querySelector("strong").textContent = `${total.toLocaleString("ja-JP")}点`;
  const diff = REQUIRED_TOTAL_SCORE - total;
  const message =
    diff === 0
      ? "合計OK"
      : diff > 0
        ? `あと${diff.toLocaleString("ja-JP")}点`
        : `${Math.abs(diff).toLocaleString("ja-JP")}点超過`;
  els.scoreTotal.querySelector("small").textContent = complete || total > 0 ? message : "100,000点にしてください";
}

function renderAll({ keepForm = false } = {}) {
  renderSettings();
  if (!keepForm) {
    renderMatchMetaOptions();
  }
  renderPlayers();
  renderSchedule();
  renderTeamRoster();
  if (!keepForm) {
    renderSeats();
  }
  renderStandings();
  renderRankingVisibility();
  renderHistory();
  renderEditState();
  setView(activeView);
}

function renderRankingVisibility() {
  const canViewRanking =
    remoteSettingsLoaded && (state.teamSettings?.rankingPublic !== false || isAdminSession);
  els.rankingTab.hidden = !canViewRanking;
  els.viewTabs.classList.toggle("ranking-hidden", !canViewRanking);
  if (!canViewRanking && activeView === "ranking") activeView = "input";
}

async function removeMatch(matchId) {
  if (editingMatchId === matchId) {
    clearEditingMatch();
  }
  setStatus("削除中");
  const { error } = await db.from("matches").delete().eq("id", matchId);
  if (error) {
    console.error(error);
    alert("対局を削除できませんでした。");
    setStatus("保存エラー", true);
    return;
  }
  await loadRemoteState();
}

function collectMatchForm() {
  const rows = [...document.querySelectorAll(".seat-row")];
  const seats = rows.map((row) => ({
    playerId: row.querySelector(".seat-player").value,
    score: Number(row.querySelector(".seat-score").value),
  }));
  const ids = seats.map((seat) => seat.playerId);
  if (ids.some((id) => !id) || new Set(ids).size !== 4) {
    throw new Error("4人の選手を重複なしで選択してください。");
  }
  if (seats.some((seat) => !Number.isFinite(seat.score))) {
    throw new Error("素点を入力してください。");
  }
  const total = seats.reduce((sum, seat) => sum + Number(seat.score), 0);
  if (total !== REQUIRED_TOTAL_SCORE) {
    throw new Error(`4人の合計点が100,000点になるように入力してください。現在は${total.toLocaleString("ja-JP")}点です。`);
  }
  const tableName = els.tableName.value;
  const roundNumber = Number(els.roundNumber.value);
  const used = state.matches.some(
    (match) =>
      match.id !== editingMatchId &&
      (match.tableName || "A") === tableName &&
      Number(match.roundNumber || 1) === roundNumber,
  );
  if (used) {
    throw new Error(`${tableName}卓${roundNumber}回戦はすでに登録されています。別の卓・回戦を選んでください。`);
  }
  return {
    id: crypto.randomUUID(),
    tableName,
    roundNumber,
    memo: "",
    createdAt: new Date().toISOString(),
    seats,
  };
}

async function saveMatchFromForm() {
  const match = collectMatchForm();
  if (editingMatchId) {
    setStatus("修正中");
    const { error: matchUpdateError } = await db
      .from("matches")
      .update({
        table_name: match.tableName,
        round_number: match.roundNumber,
      })
      .eq("id", editingMatchId);
    if (matchUpdateError) {
      console.error(matchUpdateError);
      alert("卓・回戦を更新できませんでした。");
      setStatus("保存エラー", true);
      return;
    }
    const { error: deleteError } = await db.from("scores").delete().eq("match_id", editingMatchId);
    if (deleteError) {
      console.error(deleteError);
      alert("修正前のスコアを更新できませんでした。");
      setStatus("保存エラー", true);
      return;
    }
    const { error: insertError } = await db.from("scores").insert(
      match.seats.map((seat) => ({
        match_id: editingMatchId,
        participant_id: seat.playerId,
        score: seat.score,
      })),
    );
    if (insertError) {
      console.error(insertError);
      alert("修正したスコアを保存できませんでした。");
      setStatus("保存エラー", true);
      return;
    }
    editingMatchId = null;
  } else {
    setStatus("保存中");
    const { data: createdMatch, error: matchError } = await db
      .from("matches")
      .insert({
        table_name: match.tableName,
        round_number: match.roundNumber,
      })
      .select("id")
      .single();
    if (matchError) {
      console.error(matchError);
      alert("対局を作成できませんでした。");
      setStatus("保存エラー", true);
      return;
    }
    const { error: scoresError } = await db.from("scores").insert(
      match.seats.map((seat) => ({
        match_id: createdMatch.id,
        participant_id: seat.playerId,
        score: seat.score,
      })),
    );
    if (scoresError) {
      console.error(scoresError);
      await db.from("matches").delete().eq("id", createdMatch.id);
      alert("スコアを保存できませんでした。");
      setStatus("保存エラー", true);
      return;
    }
  }
  els.matchForm.reset();
  await loadRemoteState();
}

function setView(view) {
  if (view === "ranking" && state.teamSettings?.rankingPublic === false && !isAdminSession) {
    view = "input";
  }
  activeView = view;
  const isInput = view === "input";
  const isSchedule = view === "schedule";
  const isTeam = view === "team";
  const isRanking = view === "ranking";
  els.inputPage.classList.toggle("active", isInput);
  els.schedulePage.classList.toggle("active", isSchedule);
  els.teamPage.classList.toggle("active", isTeam);
  els.rankingPage.classList.toggle("active", isRanking);
  els.inputTab.classList.toggle("active", isInput);
  els.scheduleTab.classList.toggle("active", isSchedule);
  els.teamTab.classList.toggle("active", isTeam);
  els.rankingTab.classList.toggle("active", isRanking);
  els.inputTab.setAttribute("aria-selected", String(isInput));
  els.scheduleTab.setAttribute("aria-selected", String(isSchedule));
  els.teamTab.setAttribute("aria-selected", String(isTeam));
  els.rankingTab.setAttribute("aria-selected", String(isRanking));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[char];
  });
}

els.matchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await saveMatchFromForm();
  } catch (error) {
    alert(error.message);
  }
});

els.inputTab.addEventListener("click", () => setView("input"));
els.scheduleTab.addEventListener("click", () => setView("schedule"));
els.teamTab.addEventListener("click", () => setView("team"));
els.rankingTab.addEventListener("click", () => setView("ranking"));
els.schedulePlayerSelect.addEventListener("change", () => {
  selectedSchedulePlayer = els.schedulePlayerSelect.value;
  renderSchedule();
});
els.cancelEditButton.addEventListener("click", clearEditingMatch);
els.closeDetailButton.addEventListener("click", () => els.playerDetailDialog.close());
els.tableName.addEventListener("change", handleMatchMetaChange);
els.roundNumber.addEventListener("change", handleMatchMetaChange);

renderAll();
loadRemoteState();
setInterval(() => {
  if (document.visibilityState === "visible" && !editingMatchId) {
    loadRemoteState({ keepForm: true });
  }
}, 5000);
