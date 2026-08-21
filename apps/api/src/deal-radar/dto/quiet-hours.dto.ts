import { IsMilitaryTime } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §2: quiet_hours_start/end, e.g. "22:00"-"07:00". */
export class QuietHoursDto {
  @IsMilitaryTime()
  start!: string;

  @IsMilitaryTime()
  end!: string;
}
