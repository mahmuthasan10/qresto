/**
 * Script to create Platform Admin manually.
 * Usage: node backend/create_platform_admin.js <email> <password> [name]
 */

const bcrypt = require('bcryptjs');
const prisma = require('./src/config/database');

async function main() {
    const args = process.argv.slice(2);
    const email = args[0];
    const password = args[1];
    const name = args[2] || 'Platform Admin';

    if (!email || !password) {
        console.error('Kullanım: node backend/create_platform_admin.js <email> <password> [name]');
        process.exit(1);
    }

    try {
        const existing = await prisma.platformAdmin.findUnique({
            where: { email }
        });

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        if (existing) {
            await prisma.platformAdmin.update({
                where: { email },
                data: {
                    passwordHash,
                    name
                }
            });
            console.log(`Platform admin güncellendi: ${email}`);
        } else {
            await prisma.platformAdmin.create({
                data: {
                    email,
                    passwordHash,
                    name
                }
            });
            console.log(`Platform admin başarıyla oluşturuldu: ${email}`);
        }
    } catch (err) {
        console.error('Hata oluştu:', err);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
