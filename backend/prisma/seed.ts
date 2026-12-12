import { PrismaClient, SessionStatus, SessionType, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  REAL_TEACHER_ACCOUNTS,
  SEED_CLUBS,
  SEED_STUDENT_ROWS,
  SEED_TRANSPORT_ROUTES,
} from './seed-data';

const prisma = new PrismaClient();

function getMondayOfCurrentVnWeek(): string {
  const nowVn = new Date(Date.now() + 7 * 3600_000);
  const dateStr = nowVn.toISOString().slice(0, 10);
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const WEEKDAY_VN: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
};

async function main() {
  console.log('Seeding SCMS database (2026-2027)...');

  const testPasswordHash = await bcrypt.hash('FptHue@2026', 10);

  // 1. Core staff accounts (real Vietnamese names, no role-placeholder names)
  const coreStaff = [
    {
      email: 'superadmin@fpt.edu.vn',
      fullName: 'Nguyễn Minh Quân',
      role: UserRole.SUPER_ADMIN,
    },
    {
      email: 'clubadmin@fpt.edu.vn',
      fullName: 'Nghiêm Tú Minh Hoà',
      role: UserRole.CLUB_ADMIN,
    },
    {
      email: 'homeroom@fpt.edu.vn',
      fullName: 'Nguyễn Thị Lan Anh',
      role: UserRole.HOMEROOM_TEACHER,
      homeroomClass: '6A1',
    },
    {
      email: 'transport@fpt.edu.vn',
      fullName: 'Trần Văn Hùng',
      role: UserRole.TRANSPORT_STAFF,
    },
    {
      email: 'media@fpt.edu.vn',
      fullName: 'Lê Thảo Nguyên',
      role: UserRole.MEDIA_STAFF,
    },
  ];

  for (const u of coreStaff) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        passwordHash: testPasswordHash,
        fullName: u.fullName,
        role: u.role,
        homeroomClass: u.homeroomClass || null,
        isActive: true,
      },
      create: {
        email: u.email,
        passwordHash: testPasswordHash,
        fullName: u.fullName,
        role: u.role,
        homeroomClass: u.homeroomClass || null,
        isActive: true,
      },
    });
  }

  // 2. Real Club Teachers from DSDV.xlsx
  const teacherIdByName = new Map<string, string>();
  for (const t of REAL_TEACHER_ACCOUNTS) {
    const user = await prisma.user.upsert({
      where: { email: t.email },
      update: {
        passwordHash: testPasswordHash,
        fullName: t.fullName,
        role: UserRole.CLUB_TEACHER,
        isActive: true,
      },
      create: {
        email: t.email,
        passwordHash: testPasswordHash,
        fullName: t.fullName,
        role: UserRole.CLUB_TEACHER,
        isActive: true,
      },
    });
    teacherIdByName.set(t.fullName, user.id);
  }

  // 3. Academic Year 2026-2027
  await prisma.academicYear.updateMany({
    where: { name: { not: '2026-2027' } },
    data: { isCurrent: false },
  });

  const academicYear = await prisma.academicYear.upsert({
    where: { name: '2026-2027' },
    update: { isCurrent: true },
    create: {
      name: '2026-2027',
      startDate: new Date('2026-09-01T00:00:00Z'),
      endDate: new Date('2027-06-30T23:59:59Z'),
      isCurrent: true,
    },
  });

  // 4. Transport Routes (XT-01 .. XT-13)
  const routeIdByCode = new Map<string, string>();
  for (const r of SEED_TRANSPORT_ROUTES) {
    const route = await prisma.transportRoute.upsert({
      where: { code: r.code },
      update: {
        name: r.name,
        driverName: r.driverName,
        driverPhone: r.driverPhone,
        monitorName: r.monitorName,
        isActive: true,
      },
      create: {
        code: r.code,
        name: r.name,
        driverName: r.driverName,
        driverPhone: r.driverPhone,
        monitorName: r.monitorName,
        isActive: true,
      },
    });
    routeIdByCode.set(r.code, route.id);
  }

  // 5. All 32 Clubs + Teacher Assignments + Upcoming Weekly Sessions
  const clubIdByCode = new Map<string, string>();
  const monday = getMondayOfCurrentVnWeek();

  for (const c of SEED_CLUBS) {
    const scheduleRule = `${WEEKDAY_VN[c.weekday]} (${c.startTime} - ${c.endTime})`;
    const club = await prisma.club.upsert({
      where: { code: c.code },
      update: {
        academicYearId: academicYear.id,
        name: c.name,
        description: `${c.teacherTitle} phụ trách • ${c.group === 'TEC' ? 'CLB TEC' : c.group === 'FHU_TH' ? 'CLB FHU Tiểu học' : 'CLB FHU Trung học'}`,
        scheduleRule,
        location: c.location,
        maxCapacity: c.maxCapacity,
        isActive: true,
      },
      create: {
        academicYearId: academicYear.id,
        code: c.code,
        name: c.name,
        description: `${c.teacherTitle} phụ trách • ${c.group === 'TEC' ? 'CLB TEC' : c.group === 'FHU_TH' ? 'CLB FHU Tiểu học' : 'CLB FHU Trung học'}`,
        scheduleRule,
        location: c.location,
        maxCapacity: c.maxCapacity,
        isActive: true,
      },
    });
    clubIdByCode.set(c.code, club.id);

    const teacherId = teacherIdByName.get(c.teacherName);
    if (teacherId) {
      await prisma.clubTeacher.upsert({
        where: {
          clubId_teacherId: {
            clubId: club.id,
            teacherId,
          },
        },
        update: { isLead: true },
        create: {
          clubId: club.id,
          teacherId,
          isLead: true,
        },
      });
    }

    // Create 3 weekly sessions (this week + next 2 weeks) if not already present
    for (let w = 0; w < 3; w++) {
      const dateStr = addDays(monday, w * 7 + (c.weekday - 1));
      const sessionDate = new Date(`${dateStr}T00:00:00.000+07:00`);
      const existing = await prisma.session.findFirst({
        where: {
          clubId: club.id,
          sessionDate,
          startTime: c.startTime,
        },
      });
      if (!existing) {
        await prisma.session.create({
          data: {
            clubId: club.id,
            sessionDate,
            startTime: c.startTime,
            endTime: c.endTime,
            type: SessionType.REGULAR,
            status: SessionStatus.SCHEDULED,
            topic: `Sinh hoạt định kỳ - ${c.name}`,
          },
        });
      }
    }
  }

  // 6. All Students & Club Enrollments from DSHS.xlsx
  const studentIdByMshs = new Map<string, string>();
  for (const row of SEED_STUDENT_ROWS) {
    const mshs = row.mshs!;
    const routeId = row.routeCode ? routeIdByCode.get(row.routeCode) || null : null;

    if (!studentIdByMshs.has(mshs)) {
      const gradeMatch = row.className.match(/^\d+/);
      const grade = gradeMatch ? `Khối ${gradeMatch[0]}` : null;
      const student = await prisma.student.upsert({
        where: { mshs },
        update: {
          fullName: row.fullName,
          className: row.className,
          grade,
          ...(routeId ? { defaultRouteId: routeId } : {}),
          isActive: true,
        },
        create: {
          mshs,
          fullName: row.fullName,
          className: row.className,
          grade,
          parentName: `Phụ huynh em ${row.fullName}`,
          parentPhone: '0905000000',
          parentEmail: null,
          photoConsent: true,
          defaultRouteId: routeId,
          isActive: true,
        },
      });
      studentIdByMshs.set(mshs, student.id);
    }

    const clubId = clubIdByCode.get(row.clubCode);
    const studentId = studentIdByMshs.get(mshs);
    if (clubId && studentId) {
      await prisma.clubEnrollment.upsert({
        where: {
          clubId_studentId: {
            clubId,
            studentId,
          },
        },
        update: {
          isActive: !row.droppedOut,
        },
        create: {
          clubId,
          studentId,
          isActive: !row.droppedOut,
        },
      });
    }
  }

  console.log(
    `Seed completed: ${SEED_CLUBS.length} clubs, ${REAL_TEACHER_ACCOUNTS.length} teachers, ${studentIdByMshs.size} unique students, ${SEED_STUDENT_ROWS.length} enrollments.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
