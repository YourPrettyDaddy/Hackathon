import { bad, route } from "@/lib/api";
import { demoResetAllowed, resetSkillDemo } from "@/lib/demo-skills";

/** Demos only: put the «Ур чадвар» sample data back. */
export const POST = route(() => {
  if (!demoResetAllowed()) bad("Демо сэргээх боломжгүй.", 403);
  return resetSkillDemo();
});
