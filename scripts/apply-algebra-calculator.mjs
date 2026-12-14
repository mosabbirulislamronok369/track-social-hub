import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sidebarPath = path.join(root, "src/app/components/Sidebar.tsx");
const pagePath = path.join(root, "src/app/page.tsx");
const calculatorPath = path.join(root, "src/app/components/AlgebraCalculator.tsx");

function readRequired(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} পাওয়া যায়নি: ${path.relative(root, filePath)}. Project-এর root folder থেকে script চালাও।`);
  }
  return fs.readFileSync(filePath, "utf8");
}

let sidebar = readRequired(sidebarPath, "Sidebar file");
let page = readRequired(pagePath, "App page");
if (!fs.existsSync(calculatorPath)) {
  throw new Error("AlgebraCalculator.tsx পাওয়া যায়নি। ZIP-এর src folder Project-এর src folder-এ merge হয়েছে কি না দেখো।");
}

const calculatorIcon = '<svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]"><rect x="4" y="2.8" width="16" height="18.4" rx="2.2" stroke="currentColor" strokeWidth="1.6"/><rect x="7" y="5.7" width="10" height="3.2" rx=".7" stroke="currentColor" strokeWidth="1.3"/><path d="M7.5 13h1m3 0h1m3 0h1m-9 4h1m3 0h1m3 0h1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>';

// Add the section type without replacing any existing sections (Weather/Ramadan/etc.).
if (!/\|\s*"algebra"/.test(sidebar)) {
  const typeStart = sidebar.indexOf("export type SidebarSection =");
  if (typeStart < 0) throw new Error("SidebarSection type পাওয়া যায়নি; Sidebar.tsx-এর structure আলাদা।");
  const dashboardToken = '| "dashboard"';
  const dashboardIndex = sidebar.indexOf(dashboardToken, typeStart);
  if (dashboardIndex < 0) throw new Error('SidebarSection-এর "dashboard" item পাওয়া যায়নি।');
  const insertAt = dashboardIndex + dashboardToken.length;
  sidebar = sidebar.slice(0, insertAt) + '\n  | "algebra"' + sidebar.slice(insertAt);
}

// Insert the calculator menu item after Dashboard; preserve every existing item.
if (!/id:\s*"algebra"/.test(sidebar)) {
  const dashboardNav = /({\s*id:\s*"dashboard"\s*,\s*label:\s*"Dashboard"\s*,\s*icon:\s*<IconDashboard\s*\/>\s*},?)/;
  if (!dashboardNav.test(sidebar)) throw new Error('NAV_ITEMS-এ Dashboard entry পাওয়া যায়নি।');
  sidebar = sidebar.replace(dashboardNav, `$1\n  { id: "algebra", label: "Algebra Calculator", icon: ${calculatorIcon} },`);
}

// Add the page import if it is not present yet.
if (!page.includes('from "./components/AlgebraCalculator"')) {
  const importAnchor = /import Dashboard from "\.\/components\/Dashboard";?/;
  if (!importAnchor.test(page)) throw new Error('page.tsx-এ Dashboard import পাওয়া যায়নি।');
  page = page.replace(importAnchor, (line) => `${line}\nimport AlgebraCalculator from "./components/AlgebraCalculator";`);
}

// Wire the sidebar selection to the calculator component.
if (!/case\s+"algebra"\s*:/.test(page)) {
  const dashboardCase = /(case\s+"dashboard"\s*:\s*\n\s*return\s+<Dashboard\s*\/>\s*;)/;
  if (!dashboardCase.test(page)) throw new Error('page.tsx-এ Dashboard switch case পাওয়া যায়নি।');
  page = page.replace(dashboardCase, `$1\n      case "algebra":\n        return <AlgebraCalculator />;`);
}

function writeWithBackup(filePath, content, suffix) {
  const original = fs.readFileSync(filePath, "utf8");
  if (original === content) return false;
  const backupPath = `${filePath}.before-${suffix}.bak`;
  if (!fs.existsSync(backupPath)) fs.writeFileSync(backupPath, original, "utf8");
  fs.writeFileSync(filePath, content, "utf8");
  return true;
}

const changedSidebar = writeWithBackup(sidebarPath, sidebar, "algebra");
const changedPage = writeWithBackup(pagePath, page, "algebra");
console.log("Algebra Calculator integration complete.");
console.log(`Sidebar: ${changedSidebar ? "updated (backup created)" : "already integrated"}`);
console.log(`Page: ${changedPage ? "updated (backup created)" : "already integrated"}`);
console.log("Step-by-Step and Normal modes are available. No database, storage, or API key is required.");
