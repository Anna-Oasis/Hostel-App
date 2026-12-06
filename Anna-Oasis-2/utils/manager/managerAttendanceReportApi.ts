import api from "@/api";
import { getToken } from "@/utils/authUtils";
import * as XLSX from "xlsx-js-style";

export type AttendanceStatus =
  | "PRESENT"
  | "ABSENT"
  | "LEAVE"
  | "NOT_MARKED"
  | "CONFLICT";

export type ManagerAttendanceReportRequest = {
  fromDate: string;
  toDate: string;
  admissionSessionId: number;
  hostelBlock: string;
};

export type ManagerAttendanceReportStudent = {
  rollNo: string;
  name: string;
  roomNumber: number | null;
  floor: number | null;
  hostelBlock: string | null;
  attendance: Record<string, AttendanceStatus>;
};

export type ManagerAttendanceReportWarning = {
  code: string;
  date?: string;
  hostel?: string;
  floor?: number;
  rollNo?: string;
  recordIds?: number[];
  admissionIds?: number[];
  reason?: string;
  rollNumbers?: string[];
};

export type ManagerAttendanceReportResponse = {
  success: boolean;
  filters: {
    fromDate: string;
    toDate: string;
    admissionSessionId: number;
    academicYear: string;
    hostelBlock: string;
  };
  dates: string[];
  students: ManagerAttendanceReportStudent[];
  summary: {
    studentCount: number;
    dateCount: number;
  };
  warnings: ManagerAttendanceReportWarning[];
  message: string;
};

export async function getManagerAttendanceReport(
  reportFilters: ManagerAttendanceReportRequest
) {
  try {
    const token = await getToken();
    if (!token) {
      throw new Error("User is not authenticated");
    }

    const response = await api.post<ManagerAttendanceReportResponse>(
      "/api/manager/attendance/report",
      reportFilters,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    console.log(response.data)
    return response.data;
  } catch (error: unknown) {
    const apiError = error as {
      response?: { data?: { message?: string } };
      message?: string;
    };
    window.alert(
      [
        "Fetch Error",
        apiError.response?.data?.message ||
          apiError.message ||
          "An error occurred while generating attendance report",
      ]
        .filter(Boolean)
        .join("\n")
    );
    throw error;
  }
}

//Export attendance 
export type StudentAttendanceSummary = {
  present: number;
  absent: number;
  onLeave: number;
  notMarked: number;
  conflict: number;
  percentage: string;
};
export const getStudentSummary = (
  student: ManagerAttendanceReportStudent
): StudentAttendanceSummary => {
  const statuses = Object.values(student.attendance);

  const present = statuses.filter(
    (status) => status === "PRESENT"
  ).length;

  const absent = statuses.filter(
    (status) => status === "ABSENT"
  ).length;

  const onLeave = statuses.filter(
    (status) => status === "LEAVE"
  ).length;

  const notMarked = statuses.filter(
    (status) => status === "NOT_MARKED"
  ).length;

  const conflict = statuses.filter(
    (status) => status === "CONFLICT"
  ).length;

  // Leave days are excluded from the attendance percentage.
  const markedDays = present + absent;

  const percentage =
    markedDays === 0
      ? "0.0%"
      : `${((present / markedDays) * 100).toFixed(1)}%`;

  return {
    present,
    absent,
    onLeave,
    notMarked,
    conflict,
    percentage,
  };
};

const attendanceExportLabels: Record<AttendanceStatus, string> = {
  PRESENT: "P",
  ABSENT: "A",
  LEAVE: "L",
  NOT_MARKED: "NA",
  CONFLICT: "CONFLICT",
};

export const exportAttendance = (
  filteredStudents: ManagerAttendanceReportStudent[],
  report: ManagerAttendanceReportResponse
) => {
  if (!report) return;

  const data = filteredStudents.map((student) => {
    const summary = getStudentSummary(student);

    const row: Record<string, any> = {
      "Roll No": student.rollNo,
      Name: student.name,
      Floor: student.floor,
      Room: student.roomNumber,
      "On Leave": summary.onLeave,
      "Not Marked": summary.notMarked,
      Conflict: summary.conflict,
    };

    for (const date of report.dates) {
      const status = student.attendance[date];
      row[date] = attendanceExportLabels[status] ?? status;
    }

    row["Total Present"] = summary.present;
    row["Total Absent"] = summary.absent;
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const firstDateColumn = 7; // Four student fields and three status totals.

  filteredStudents.forEach((student, index) => {
    report.dates.forEach((date, dateIndex) => {
      const status = student.attendance[date];
      if (status !== "PRESENT" && status !== "ABSENT") return;

      const address = XLSX.utils.encode_cell({
        r: index + 1,
        c: firstDateColumn + dateIndex,
      });
      worksheet[address].s = {
        fill: {
          patternType: "solid",
          fgColor: { rgb: status === "PRESENT" ? "FFC6EFCE" : "FFFFC7CE" },
        },
      };
    });
  });

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");

  XLSX.writeFile(workbook, "Attendance_Report.xlsx");
};
