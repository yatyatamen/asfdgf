import { DepartmentDirectory } from "@/components/DepartmentDirectory";
import { FinalCodeTerminal } from "@/components/FinalCodeTerminal";
import { MirrorRestorePanel } from "@/components/MirrorRestorePanel";
import { StatusBoard } from "@/components/StatusBoard";

export function OverviewDashboard() {
  return (
    <div className="compact-overview">
      <header className="compact-overview-heading">
        <h1>HTW · PROJECT EVERGREEN</h1>
        <span>ROOM 215</span>
      </header>
      <StatusBoard compact />
      <div className="compact-lower-grid">
        <DepartmentDirectory compact />
        <FinalCodeTerminal compact />
        <MirrorRestorePanel compact />
      </div>
    </div>
  );
}
