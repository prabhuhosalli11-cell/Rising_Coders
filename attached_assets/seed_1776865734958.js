require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

// 1. Create a high-performance connection pool
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// 2. Attach the adapter
const adapter = new PrismaPg(pool);

// 3. Boot Prisma with the new architecture
const prisma = new PrismaClient({ adapter });

async function main() {
    console.log("🌱 Seeding database...");
    await prisma.user.createMany({
        data: [
            { id: "user_001", name: "Alex Striker", tier: "Gold", status: "Active" },
            { id: "user_002", name: "Jordan Defender", tier: "Silver", status: "Active" },
            { id: "user_004", name: "Riley Goalie", tier: "Platinum", status: "Active" }
        ],
        skipDuplicates: true,
    });
    console.log("✅ Database seeded successfully!");
}

main().catch(e => {
    console.error("❌ Seeding failed:");
    console.error(e);
}).finally(() => {
    prisma.$disconnect();
    pool.end(); // Always close the pool!
});