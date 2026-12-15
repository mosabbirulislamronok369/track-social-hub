import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sidebarPath = path.join(root, "src/app/components/Sidebar.tsx");
const pagePath = path.join(root, "src/app/page.tsx");
const componentPath = path.join(root, "src/app/components/LandCalculator.tsx");

function readRequired(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} পাওয়া যায়নি: ${path.relative(root, filePath)}. Project-এর root folder থেকে script চালাও।`);
  }
  return fs.readFileSync(filePath, "utf8");
}

let sidebar = readRequired(sidebarPath, "Sidebar file");
let page = readRequired(pagePath, "App page");
if (!fs.existsSync(componentPath)) {
  throw new Error("LandCalculator.tsx পাওয়া যায়নি। ZIP-এর src folder Project-এর src folder-এ merge হয়েছে কি না দেখো।");
}

const landIcon = '<svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]"><path d="M3.5 8.5 12 4l8.5 4.5v11H3.5v-11Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M3.5 8.5 12 13l8.5-4.5M12 13v6.5M7.5 10.6v3.2m9-3.2v3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>';

// Extend the existing navigation union without deleting other feature keys.
if (!/\|\s*"land"/.test(sidebar)) {
  const typeStart = sidebar.indexOf("export type SidebarSection =");
  if (typeStart < 0) throw new Error("SidebarSection type পাওয়া যায়নি; Sidebar.tsx-এর structure আলাদা।");
  const dashboardToken = '| "dashboard"';
  const dashboardIndex = sidebar.indexOf(dashboardToken, typeStart);
  if (dashboardIndex < 0) throw new Error('SidebarSection-এর "dashboard" item পাওয়া যায়নি।');
  const insertAt = dashboardIndex + dashboardToken.length;
  sidebar = sidebar.slice(0, insertAt) + '\n  | "land"' + sidebar.slice(insertAt);
}

// Add the sidebar item after Dashboard if it is not already present.
if (!/id:\s*"land"/.test(sidebar)) {
  const dashboardNav = /({\s*id:\s*"dashboard"\s*,\s*label:\s*"Dashboard"\s*,\s*icon:\s*<IconDashboard\s*\/>\s*},?)/;
  if (!dashboardNav.test(sidebar)) throw new Error("NAV_ITEMS-এ Dashboard entry পাওয়া যায়নি; Sidebar.tsx-এর format আলাদা।");
  sidebar = sidebar.replace(dashboardNav, `$1\n  { id: "land", label: "Land Calculator", icon: ${landIcon} },`);
}

if (!page.includes('from "./components/LandCalculator"')) {
  const importAnchor = /import Dashboard from "\.\/components\/Dashboard";?/;
  if (!importAnchor.test(page)) throw new Error('page.tsx-এ Dashboard import পাওয়া যায়নি।');
  page = page.replace(importAnchor, (line) => `${line}\nimport LandCalculator from "./components/LandCalculator";`);
}

if (!/case\s+"land"\s*:/.test(page)) {
  const dashboardCase = /(case\s+"dashboard"\s*:\s*\n\s*return\s+<Dashboard\s*\/>\s*;)/;
  if (!dashboardCase.test(page)) throw new Error('page.tsx-এ Dashboard switch case পাওয়া যায়নি।');
  page = page.replace(dashboardCase, `$1\n      case "land":\n        return <LandCalculator />;`);
}

function writeWithBackup(filePath, content) {
  const original = fs.readFileSync(filePath, "utf8");
  if (original === content) return false;
  const backupPath = `${filePath}.before-land.bak`;
  if (!fs.existsSync(backupPath)) fs.writeFileSync(backupPath, original, "utf8");
  fs.writeFileSync(filePath, content, "utf8");
  return true;
}

const changedSidebar = writeWithBackup(sidebarPath, sidebar);
const changedPage = writeWithBackup(pagePath, page);
console.log("Land Calculator integration complete.");
console.log(`Sidebar: ${changedSidebar ? "updated (backup created)" : "already integrated"}`);
console.log(`Page: ${changedPage ? "updated (backup created)" : "already integrated"}`);
console.log("No SQL, Supabase Storage, API key, or extra npm dependency is required.");
