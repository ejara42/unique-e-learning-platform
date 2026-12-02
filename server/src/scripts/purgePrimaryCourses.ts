import { connectMongoDB, disconnectMongoDB } from '../data/mongoConnection';
import { purgePrimarySchoolCoursesFromDatabase } from '../services/primaryScopeCleanup';

async function main() {
  const connected = await connectMongoDB();
  if (!connected) {
    console.error('[EduSphere Cleanup] Failed to connect to MongoDB.');
    process.exit(1);
  }

  try {
    const report = await purgePrimarySchoolCoursesFromDatabase();
    console.log('[EduSphere Cleanup] Primary school course purge complete:', JSON.stringify(report, null, 2));
  } finally {
    await disconnectMongoDB();
  }
}

main().catch((err) => {
  console.error('[EduSphere Cleanup Fatal]', err);
  process.exit(1);
});
