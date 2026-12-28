import { backButton } from "@/lib/leave-block";

// This file runs before the router starts. The browser tells its listeners about Back in the order they were added, so one added by a page is too late to stop it.
window.addEventListener("popstate", (e) => backButton.ask?.(e));
