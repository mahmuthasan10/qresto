const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seed() {
    console.log('Seeding subscription packages...');

    const packages = [
        {
            name: 'Basic',
            slug: 'basic',
            monthlyPrice: 299.99,
            yearlyPrice: 2699.99,
            maxTables: 5,
            maxMenuItems: 30,
            maxStaff: 2,
            analyticsScope: 'daily',
            sortOrder: 1,
            isActive: true,
        },
        {
            name: 'Medium',
            slug: 'medium',
            monthlyPrice: 499.99,
            yearlyPrice: 4499.99,
            maxTables: 15,
            maxMenuItems: 80,
            maxStaff: 5,
            analyticsScope: 'last_30_days',
            sortOrder: 2,
            isActive: true,
        },
        {
            name: 'Pro',
            slug: 'pro',
            monthlyPrice: 699.99,
            yearlyPrice: 5999.99,
            maxTables: 60,
            maxMenuItems: 400,
            maxStaff: 25,
            analyticsScope: 'all',
            sortOrder: 3,
            isActive: true,
        },
    ];

    const packageMap = {};
    for (const pkg of packages) {
        const p = await prisma.subscriptionPackage.upsert({
            where: { slug: pkg.slug },
            update: {
                name: pkg.name,
                monthlyPrice: pkg.monthlyPrice,
                yearlyPrice: pkg.yearlyPrice,
                maxTables: pkg.maxTables,
                maxMenuItems: pkg.maxMenuItems,
                maxStaff: pkg.maxStaff,
                analyticsScope: pkg.analyticsScope,
                sortOrder: pkg.sortOrder,
                isActive: pkg.isActive,
            },
            create: pkg,
        });
        packageMap[p.slug] = p;
        console.log(`Package ${p.name} ready with ID ${p.id}`);
    }

    // Connect existing restaurants:
    // Mevcut subscriptionPlan değeri basic, starter veya trial ise Basic pakete, pro ise Pro pakete bağlanır. subscriptionExpiresAt null ise 14 gün yaz.
    const restaurants = await prisma.restaurant.findMany();
    for (const r of restaurants) {
        let targetPkg = packageMap['basic'];
        if (r.subscriptionPlan === 'pro') {
            targetPkg = packageMap['pro'];
        } else if (r.subscriptionPlan === 'medium') {
            targetPkg = packageMap['medium'];
        }

        const expiresAt = r.subscriptionExpiresAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
        await prisma.restaurant.update({
            where: { id: r.id },
            data: {
                packageId: targetPkg.id,
                subscriptionExpiresAt: expiresAt,
            }
        });
        console.log(`Connected restaurant ${r.name} to package ${targetPkg.name}`);
    }

    // Ensure platform setting exists
    await prisma.platformSetting.upsert({
        where: { id: 1 },
        update: {},
        create: {
            id: 1,
            supportEmail: 'destek@qresto.app',
            supportPhone: null,
            posCommissionRate: null,
        }
    });

    console.log('Seed completed successfully!');
}

seed()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
