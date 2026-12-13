import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sidebarPath = path.join(root, "src/app/components/Sidebar.tsx");
const pagePath = path.join(root, "src/app/page.tsx");
const weatherComponentPath = path.join(root, "src/app/components/WeatherDashboard.tsx");

function readRequired(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} পাওয়া যায়নি: ${path.relative(root, filePath)}. Project-এর root folder থেকে script চালাও।`);
  }
  return fs.readFileSync(filePath, "utf8");
}

let sidebar = readRequired(sidebarPath, "Sidebar file");
let page = readRequired(pagePath, "App page");
if (!fs.existsSync(weatherComponentPath)) {
  throw new Error("WeatherDashboard.tsx পাওয়া যায়নি। ZIP-এর src folder merge হয়েছে কি না দেখো।");
}

const weatherIcon = '<svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]"><path d="M7.5 18.5h9a4.5 4.5 0 000-9h-.6A6 6 0 005 11.2a3.7 3.7 0 002.5 7.3z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 21l1-1.5M13 21l1-1.5M18 21l1-1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>';

// Add the section type without replacing any existing sidebar sections.
if (!/\|\s*"weather"/.test(sidebar)) {
  const typeStart = sidebar.indexOf("export type SidebarSection =");
  if (typeStart < 0) throw new Error("SidebarSection type পাওয়া যায়নি; Sidebar.tsx-এর structure আলাদা।");
  const dashboardToken = '| "dashboard"';
  const dashboardIndex = sidebar.indexOf(dashboardToken, typeStart);
  if (dashboardIndex < 0) throw new Error('SidebarSection-এর "dashboard" item পাওয়া যায়নি।');
  const insertAt = dashboardIndex + dashboardToken.length;
  sidebar = sidebar.slice(0, insertAt) + '\n  | "weather"' + sidebar.slice(insertAt);
}

// Add one navigation item after Dashboard; preserve all existing menu entries.
if (!/id:\s*"weather"/.test(sidebar)) {
  const dashboardNav = /({\s*id:\s*"dashboard"\s*,\s*label:\s*"Dashboard"\s*,\s*icon:\s*<IconDashboard\s*\/>\s*},?)/;
  if (!dashboardNav.test(sidebar)) throw new Error("Dashboard navigation item পাওয়া যায়নি; Sidebar.tsx-এর NAV_ITEMS format আলাদা।");
  sidebar = sidebar.replace(dashboardNav, `$1\n  { id: "weather", label: "Weather", icon: ${weatherIcon} },`);
}

// Add the page import if absent.
if (!page.includes('from "./components/WeatherDashboard"')) {
  const importAnchor = /import Dashboard from "\.\/components\/Dashboard";?/;
  if (!importAnchor.test(page)) throw new Error('page.tsx-এ Dashboard import পাওয়া যায়নি।');
  page = page.replace(importAnchor, (line) => `${line}\nimport WeatherDashboard from "./components/WeatherDashboard";`);
}

// Add the render branch if absent.
if (!/case\s+"weather"\s*:/.test(page)) {
  const dashboardCase = /(case\s+"dashboard"\s*:\s*\n\s*return\s+<Dashboard\s*\/>\s*;)/;
  if (!dashboardCase.test(page)) throw new Error('page.tsx-এ Dashboard switch case পাওয়া যায়নি।');
  page = page.replace(dashboardCase, `$1\n      case "weather":\n        return <WeatherDashboard />;`);
}

function writeWithBackup(filePath, content) {
  const original = fs.readFileSync(filePath, "utf8");
  if (original === content) return false;
  const backupPath = `${filePath}.before-weather.bak`;
  if (!fs.existsSync(backupPath)) fs.writeFileSync(backupPath, original, "utf8");
  fs.writeFileSync(filePath, content, "utf8");
  return true;
}

const changedSidebar = writeWithBackup(sidebarPath, sidebar);
const changedPage = writeWithBackup(pagePath, page);
console.log("Weather feature integration complete.");
console.log(`Sidebar: ${changedSidebar ? "updated (backup created)" : "already integrated"}`);
console.log(`Page: ${changedPage ? "updated (backup created)" : "already integrated"}`);
console.log("No database migration or environment key is required for this personal/non-commercial Open-Meteo integration.");
