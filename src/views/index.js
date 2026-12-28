// HTML parçalarını birleştirip sayfaya yerleştirir
import auth from "./auth.html?raw";
import header from "./header.html?raw";
import modals from "./modals.html?raw";
import sidebar from "./sidebar.html?raw";
import overview from "./tabs/overview.html?raw";
import users from "./tabs/users.html?raw";
import years from "./tabs/years.html?raw";
import exams from "./tabs/exams.html?raw";
import answerKey from "./tabs/answer-key.html?raw";
import results from "./tabs/results.html?raw";
import analysis from "./tabs/analysis.html?raw";

export function mountViews(root) {
  const tabs = [overview, users, years, exams, answerKey, results, analysis].join("\n");
  root.innerHTML = `
    ${auth}
    <div id="appScreen" class="hidden min-h-screen flex">
      <div id="sidebarOverlay" class="hidden fixed inset-0 z-30 bg-black/60 lg:hidden"></div>
      ${sidebar}
      <div class="flex-1 min-w-0 flex flex-col">
        ${header}
        <main class="flex-1 p-4 sm:p-6 space-y-5 max-w-6xl w-full mx-auto">
          ${tabs}
        </main>
      </div>
    </div>
    ${modals}
  `;
}
