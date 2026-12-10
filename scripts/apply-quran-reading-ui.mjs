import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dashboardPath = path.join(root, "src", "app", "components", "Dashboard.tsx");
const leaderboardPath = path.join(root, "src", "app", "components", "Leaderboard.tsx");

function readRequired(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} was not found: ${path.relative(root, filePath)}`);
  }
  return fs.readFileSync(filePath, "utf8");
}

function replaceOnce(source, search, replacement, label) {
  const first = source.indexOf(search);
  if (first < 0) {
    throw new Error(`Could not find the expected ${label} marker. No files have been changed.`);
  }
  if (source.indexOf(search, first + search.length) >= 0) {
    throw new Error(`Found more than one ${label} marker. No files have been changed.`);
  }
  return source.slice(0, first) + replacement + source.slice(first + search.length);
}

let dashboard = readRequired(dashboardPath, "Dashboard.tsx");
let leaderboard = readRequired(leaderboardPath, "Leaderboard.tsx");
let dashboardChanged = false;
let leaderboardChanged = false;

const dashboardImport = 'import ReadingDashboardStats from "./ReadingDashboardStats";';
if (!dashboard.includes(dashboardImport)) {
  const importAnchor = 'import WatchTimeChart from "./WatchTimeChart";';
  dashboard = replaceOnce(
    dashboard,
    importAnchor,
    `${importAnchor}\n${dashboardImport}`,
    "Dashboard import",
  );
  dashboardChanged = true;
}

if (!dashboard.includes("<ReadingDashboardStats")) {
  const renderAnchor = "      {/* CONTINUE WATCHING */}";
  dashboard = replaceOnce(
    dashboard,
    renderAnchor,
    `      <ReadingDashboardStats />\n\n${renderAnchor}`,
    "Dashboard reading-stats placement",
  );
  dashboardChanged = true;
}

const leaderboardImport = 'import ReadingLeaderboardPanel from "./ReadingLeaderboardPanel";';
if (!leaderboard.includes(leaderboardImport)) {
  const importAnchor = 'import { supabase } from "../lib/supabase";';
  leaderboard = replaceOnce(
    leaderboard,
    importAnchor,
    `${importAnchor}\n${leaderboardImport}`,
    "Leaderboard import",
  );
  leaderboardChanged = true;
}

if (!leaderboard.includes("<ReadingLeaderboardPanel")) {
  const renderAnchor = '        <div className="mb-8 flex flex-wrap gap-2">';
  leaderboard = replaceOnce(
    leaderboard,
    renderAnchor,
    `        <ReadingLeaderboardPanel scope={scope} />\n\n${renderAnchor}`,
    "Leaderboard reading-panel placement",
  );
  leaderboardChanged = true;
}

if (!dashboardChanged && !leaderboardChanged) {
  console.log("Quran reading Dashboard and Leaderboard UI already appears to be installed.");
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
if (dashboardChanged) {
  fs.copyFileSync(dashboardPath, `${dashboardPath}.before-quran-reading-${stamp}.bak`);
  fs.writeFileSync(dashboardPath, dashboard, "utf8");
}
if (leaderboardChanged) {
  fs.copyFileSync(leaderboardPath, `${leaderboardPath}.before-quran-reading-${stamp}.bak`);
  fs.writeFileSync(leaderboardPath, leaderboard, "utf8");
}

console.log("Quran reading UI integration completed.");
console.log("Dashboard.tsx and Leaderboard.tsx were updated without replacing their other code.");
console.log("Backup copies ending in .bak were created beside the original files.");
