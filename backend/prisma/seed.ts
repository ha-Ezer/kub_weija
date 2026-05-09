import { PrismaClient, Role, Currency } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  const adminPassword = await bcrypt.hash('admin123456', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@tenancy360.com' },
    update: {},
    create: {
      email: 'admin@tenancy360.com',
      passwordHash: adminPassword,
      fullName: 'Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
  });
  console.log('Created super admin:', superAdmin.email);

  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'demo-org' },
    update: {},
    create: {
      name: 'Demo Property Management',
      slug: 'demo-org',
      currency: Currency.GHS,
      timezone: 'Africa/Accra',
    },
  });
  console.log('Created organization:', demoOrg.name);

  const flowTestPassword = await bcrypt.hash('12345678', 12);

  const flowSuperAdmin = await prisma.user.upsert({
    where: { email: 'sadmin@t360.com' },
    update: {
      passwordHash: flowTestPassword,
      fullName: 'Flow Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
    create: {
      email: 'sadmin@t360.com',
      passwordHash: flowTestPassword,
      fullName: 'Flow Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
  });
  console.log('Flow super admin:', flowSuperAdmin.email);

  const flowOwner = await prisma.user.upsert({
    where: { email: 'po@t360.com' },
    update: {
      passwordHash: flowTestPassword,
      fullName: 'Flow Property Owner',
      isVerified: true,
      isSuperAdmin: false,
    },
    create: {
      email: 'po@t360.com',
      passwordHash: flowTestPassword,
      fullName: 'Flow Property Owner',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: flowOwner.id,
      },
    },
    update: { role: Role.PROPERTY_OWNER },
    create: {
      organizationId: demoOrg.id,
      userId: flowOwner.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Flow property owner:', flowOwner.email, '(Demo Property Management)');

  const ownerPassword = await bcrypt.hash('owner123456', 12);
  const propertyOwner = await prisma.user.upsert({
    where: { email: 'owner@demo.com' },
    update: {},
    create: {
      email: 'owner@demo.com',
      passwordHash: ownerPassword,
      fullName: 'John Owner',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: propertyOwner.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: propertyOwner.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Created property owner:', propertyOwner.email);

  const localTestPassword = await bcrypt.hash('12345678', 12);
  const localTestUser = await prisma.user.upsert({
    where: { email: 'test@grr.la' },
    update: {
      passwordHash: localTestPassword,
      fullName: 'Local Tester',
      isVerified: true,
    },
    create: {
      email: 'test@grr.la',
      passwordHash: localTestPassword,
      fullName: 'Local Tester',
      isVerified: true,
    },
  });
  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: localTestUser.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: localTestUser.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Local test user:', localTestUser.email);

  const demoProperty = await prisma.property.upsert({
    where: {
      id: '00000000-0000-0000-0000-000000000001',
    },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      organizationId: demoOrg.id,
      name: 'Sunrise Apartments',
      address: '123 Main Street',
      city: 'Accra',
      country: 'Ghana',
      description: 'Modern apartment complex with excellent amenities',
      amenities: ['WiFi', 'Parking', 'Security', 'Water Tank'],
    },
  });
  console.log('Created property:', demoProperty.name);

  const rooms = [
    { roomNumber: 'A101', monthlyRent: 1200, bedrooms: 1 },
    { roomNumber: 'A102', monthlyRent: 1200, bedrooms: 1 },
    { roomNumber: 'A103', monthlyRent: 1500, bedrooms: 2 },
    { roomNumber: 'B201', monthlyRent: 1500, bedrooms: 2 },
    { roomNumber: 'B202', monthlyRent: 1800, bedrooms: 3 },
  ];

  for (const roomData of rooms) {
    await prisma.room.upsert({
      where: {
        propertyId_roomNumber: {
          propertyId: demoProperty.id,
          roomNumber: roomData.roomNumber,
        },
      },
      update: {},
      create: {
        propertyId: demoProperty.id,
        roomNumber: roomData.roomNumber,
        monthlyRent: roomData.monthlyRent,
        bedrooms: roomData.bedrooms,
        bathrooms: 1,
        isFurnished: roomData.bedrooms > 1,
      },
    });
  }
  console.log('Created', rooms.length, 'rooms');

  const tenantPassword = await bcrypt.hash('tenant123456', 12);
  const tenant = await prisma.user.upsert({
    where: { email: 'tenant@demo.com' },
    update: {},
    create: {
      email: 'tenant@demo.com',
      passwordHash: tenantPassword,
      fullName: 'Mike Tenant',
      phone: '+233201234567',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: tenant.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: tenant.id,
      role: Role.TENANT,
    },
  });

  const room = await prisma.room.findFirst({
    where: { roomNumber: 'A101', propertyId: demoProperty.id },
  });

  if (room) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 6);
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 6);

    await prisma.tenancy.upsert({
      where: { id: '00000000-0000-0000-0000-000000000010' },
      update: {},
      create: {
        id: '00000000-0000-0000-0000-000000000010',
        roomId: room.id,
        tenantId: tenant.id,
        startDate,
        endDate,
        monthlyRent: room.monthlyRent,
        totalDue: 7200,
        totalPaid: 7200,
        deposit: 2400,
        telNumber: '+233201234567',
        tenantEmail: 'tenant@demo.com',
      },
    });
    console.log('Created tenancy for tenant:', tenant.email);
  }

  const agentPassword = await bcrypt.hash('agent123456', 12);
  const agent = await prisma.user.upsert({
    where: { email: 'agent@demo.com' },
    update: {},
    create: {
      email: 'agent@demo.com',
      passwordHash: agentPassword,
      fullName: 'Emma Agent',
      phone: '+233209876543',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: agent.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: agent.id,
      role: Role.REAL_ESTATE_AGENT,
    },
  });
  console.log('Created agent:', agent.email);

  console.log('\n✅ Seed completed!');
  console.log('\nDemo accounts:');
  console.log('  Super Admin: admin@tenancy360.com / admin123456');
  console.log('  Flow SA:     sadmin@t360.com / 12345678');
  console.log('  Flow owner:  po@t360.com / 12345678');
  console.log('  Owner:       owner@demo.com / owner123456');
  console.log('  Tenant:      tenant@demo.com / tenant123456');
  console.log('  Agent:       agent@demo.com / agent123456');
  console.log('  Local UI:    test@grr.la / 12345678');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
