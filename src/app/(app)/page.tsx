import { Figures } from "@/features/today/figures";
import { TodaySessions } from "@/features/today/today-sessions";
import { YearActivity } from "@/features/today/year-activity";
import { TimerField } from "@/features/timer/timer-field";

export default function TodayPage() {
  return (
    <>
      <h1 className="sr-only">Today</h1>
      <TimerField />
      <Figures />
      <YearActivity />
      <TodaySessions />
    </>
  );
}
