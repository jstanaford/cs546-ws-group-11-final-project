import {ObjectId} from 'mongodb';
import {equipment, loans} from '../../config/mongoCollections.js';
import {checkId} from '../../helpers/validation.js';

// The equipment seed can pass loanFixtures alongside count. Each fixture contains
// equipmentId, userId, loanType, issuedAt, dueDate and optionally requestId and return details.
// For active fixtures the equipment seed sets checkedOut and supplies currentLoanId.
export const seedLoans = async (seededUsers, seededEquipment) => {
  const fixtures = seededEquipment.loanFixtures ?? [];
  if (!fixtures.length) return {count: 0};

  const adminId = checkId(seededUsers.admin._id, 'seed administrator');
  const inventory = await equipment();
  const collection = await loans();
  const records = [];

  for (const fixture of fixtures) {
    const equipmentId = checkId(fixture.equipmentId, 'seed equipment');
    const item = await inventory.findOne({_id: equipmentId});
    if (!item) throw 'A loan fixture points to missing equipment.';
    const returned = fixture.returnedAt != null;
    if (!returned && (item.status !== 'checkedOut' || !item.currentLoanId)) {
      throw 'An active loan fixture needs checked-out equipment with a currentLoanId.';
    }

    records.push({
      _id: returned ? new ObjectId() : checkId(item.currentLoanId, 'seed loan'),
      equipmentId,
      userId: checkId(fixture.userId, 'seed borrower'),
      requestId: fixture.requestId ? checkId(fixture.requestId, 'seed request') : null,
      loanType: fixture.loanType,
      issuedAt: fixture.issuedAt,
      issuedBy: adminId,
      dueDate: fixture.dueDate ?? null,
      renewals: [],
      status: returned ? 'returned' : 'active',
      returnedAt: fixture.returnedAt ?? null,
      returnedBy: returned ? adminId : null,
      returnCondition: fixture.returnCondition ?? null,
      returnNote: fixture.returnNote ?? null
    });
  }

  const result = await collection.insertMany(records);
  return {count: result.insertedCount};
};
