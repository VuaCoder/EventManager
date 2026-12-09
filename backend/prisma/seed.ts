import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SCMS database...');

  const testPasswordHash = await bcrypt.hash('FptHue@2026', 10);

  const testUsers = [
    {
      email: 'superadmin@fpt.edu.vn',
      fullName: 'Nguyễn Quản Trị',
      role: UserRole.SUPER_ADMIN,
    },
    {
      email: 'clubadmin@fpt.edu.vn',
      fullName: 'Trần Điều Hành CLB',
      role: UserRole.CLUB_ADMIN,
    },
    {
      email: 'teacher@fpt.edu.vn',
      fullName: 'Lê Giáo Viên CLB',
      role: UserRole.CLUB_TEACHER,
    },
    {
      email: 'homeroom@fpt.edu.vn',
      fullName: 'Phạm Chủ Nhiệm 6A1',
      role: UserRole.HOMEROOM_TEACHER,
      homeroomClass: '6A1',
    },
    {
      email: 'transport@fpt.edu.vn',
      fullName: 'Hoàng Điều Phối Xe',
      role: UserRole.TRANSPORT_STAFF,
    },
    {
      email: 'media@fpt.edu.vn',
      fullName: 'Võ Truyền Thông',
      role: UserRole.MEDIA_STAFF,
    },
  ];

  const seededUsers = new Map<string, string>();
  for (const u of testUsers) {
    const user = await prisma.user.upsert({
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
    seededUsers.set(u.email, user.id);
  }

  const academicYear = await prisma.academicYear.upsert({
    where: { name: '2025-2026' },
    update: { isCurrent: true },
    create: {
      name: '2025-2026',
      startDate: new Date('2025-09-01T00:00:00Z'),
      endDate: new Date('2026-06-30T23:59:59Z'),
      isCurrent: true,
    },
  });

  const route1 = await prisma.transportRoute.upsert({
    where: { code: 'BUS-HUE-01' },
    update: {},
    create: {
      code: 'BUS-HUE-01',
      name: 'Tuyến An Vân Dương - Trung tâm TP Huế',
      driverName: 'Nguyễn Văn Tài',
      driverPhone: '0905123456',
      monitorName: 'Trần Thị Mai',
    },
  });

  const route2 = await prisma.transportRoute.upsert({
    where: { code: 'BUS-HUE-02' },
    update: {},
    create: {
      code: 'BUS-HUE-02',
      name: 'Tuyến Hương Thủy - Phú Vang',
      driverName: 'Lê Minh Hùng',
      driverPhone: '0905654321',
      monitorName: 'Phạm Thu Hà',
    },
  });

  const roboticsClub = await prisma.club.upsert({
    where: { code: 'CLB-ROBO-25' },
    update: {},
    create: {
      academicYearId: academicYear.id,
      code: 'CLB-ROBO-25',
      name: 'CLB Robotics & STEM',
      description: 'Lập trình robot, tư duy kỹ thuật và sáng tạo STEM.',
      scheduleRule: 'Thứ 3 & Thứ 5 (16:00 - 17:30)',
      location: 'Phòng Lab B204',
      maxCapacity: 25,
    },
  });

  const footballClub = await prisma.club.upsert({
    where: { code: 'CLB-FOOT-25' },
    update: {},
    create: {
      academicYearId: academicYear.id,
      code: 'CLB-FOOT-25',
      name: 'CLB Bóng Đá Học Đường',
      description: 'Rèn luyện thể lực, kỹ chiến thuật và tinh thần đồng đội.',
      scheduleRule: 'Thứ 2 & Thứ 4 (16:15 - 17:45)',
      location: 'Sân cỏ nhân tạo A',
      maxCapacity: 30,
    },
  });

  const sampleStudents = [
    {
      mshs: 'HS2025001',
      fullName: 'Nguyễn Minh Khôi',
      className: '6A1',
      grade: '6',
      parentName: 'Nguyễn Văn An',
      parentPhone: '0912345678',
      parentEmail: 'phuhuynh.khoi@example.com',
      photoConsent: true,
      defaultRouteId: route1.id,
      clubId: roboticsClub.id,
    },
    {
      mshs: 'HS2025002',
      fullName: 'Trần Ngọc Bảo Hân',
      className: '6A1',
      grade: '6',
      parentName: 'Trần Quốc Bảo',
      parentPhone: '0918765432',
      parentEmail: 'phuhuynh.han@example.com',
      photoConsent: false,
      defaultRouteId: route2.id,
      clubId: roboticsClub.id,
    },
    {
      mshs: 'HS2025003',
      fullName: 'Lê Hoàng Nam',
      className: '7B2',
      grade: '7',
      parentName: 'Lê Văn Sơn',
      parentPhone: '0933445566',
      parentEmail: 'phuhuynh.nam@example.com',
      photoConsent: true,
      defaultRouteId: route1.id,
      clubId: footballClub.id,
    },
  ];

  for (const s of sampleStudents) {
    const { clubId, ...studentData } = s;
    const student = await prisma.student.upsert({
      where: { mshs: studentData.mshs },
      update: {},
      create: studentData,
    });

    await prisma.clubEnrollment.upsert({
      where: {
        clubId_studentId: {
          clubId,
          studentId: student.id,
        },
      },
      update: {},
      create: {
        clubId,
        studentId: student.id,
      },
    });
  }

  await prisma.systemSetting.upsert({
    where: { key: 'fsp_integration' },
    update: {},
    create: {
      key: 'fsp_integration',
      value: {
        level: 1,
        externalUrl: '',
        embedIframeUrl: '',
        apiEndpoint: '',
        enabled: false,
      },
    },
  });

  await prisma.systemSetting.upsert({
    where: { key: 'absence_alert_rules' },
    update: {},
    create: {
      key: 'absence_alert_rules',
      value: {
        consecutiveUnexcusedThreshold: 2,
        totalUnexcusedThreshold: 3,
      },
    },
  });

  console.log('SCMS seed completed successfully.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

