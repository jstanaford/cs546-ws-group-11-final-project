import {waitlistEntries} from '../config/mongoCollections.js';
import * as helpers from '../helpers/validation.js';

export const createWaitlistEntry = async (userId, equipmentId, loanType) => {
    userId = helpers.checkId(userId);
    equipmentId = helpers.checkId(equipmentId);
    loanType = helpers.checkEnum(loanType, 'loanType', helpers.ENUMS.loanType);

    const waitlistCollection = await waitlistEntries();
    const waitlistEntry = {
        equipmentId: equipmentId,
        userId: userId,
        loanType: loanType,
        status: 'offered',
        joinedAt: new Date(),
        offeredAt: null,
        offerExpiresAt: null,
        resolvedAt: null
    };

    const insertInfo = await waitlistCollection.insertOne(waitlistEntry);
    if (!insertInfo.aknowledged || !insertInfo.insertedId) {
        throw 'Error: could not create the waitlist entry';
    }

    let insertedEntry = await waitlistCollection.findOne({_id: insertInfo.insertedId});
    if (!insertedEntry) {
        throw 'Error: waitlist entry was created but could not be found after';
    }
};

export const leaveWaitlistQueue = async (userId, equipmentId) => {
    userId = helpers.checkId(userId);
    equipmentId = helpers.checkId(equipmentId);

    const waitlistCollection = await waitlistEntries();
    const result = await waitlistCollection.deleteOne({userId: userId, equipmentId: equipmentId});
    if (result.deletedCount === 0) {
        throw 'Error: no waitlist entry found for the given user and equipment';
    }
    return {message: 'Successfully left the waitlist queue'};
};

export const getWaitlistEntriesByUserId = async (userId) => {
    userId = helpers.checkId(userId);

    const waitlistCollection = await waitlistEntries();
    const entries = await waitlistCollection.find({userId: userId}).toArray();

    return entries;
};

export const getWaitlistEntriesByEquipmentId = async (equipmentId) => {
    equipmentId = helpers.checkId(equipmentId);

    const waitlistCollection = await waitlistEntries();
    const entries = await waitlistCollection.find({equipmentId: equipmentId}).toArray();

    return entries;
};