import { DepartmentClient } from "@/components/DepartmentClient";

export const instant = false;

export default async function DepartmentPage({
  params,
}: {
  params: Promise<{ departmentId: string }>;
}) {
  const { departmentId } = await params;
  return <DepartmentClient departmentId={departmentId} />;
}
