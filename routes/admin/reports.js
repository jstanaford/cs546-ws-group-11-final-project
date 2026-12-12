import {Router} from 'express';
const router = Router();

// extra 3, reports and statistics. part c
// add your routes above the export. already mounted at /admin/reports in routes/index.js
import {getAllEquipment} from '../../data/equipment.js';
import {loans} from '../../config/mongoCollections.js';
import {getOverdueLoans} from '../../data/loans.js';
import {getEquipmentRequestStats, getEquipmentByCategory, getEquipmentByCondition, getEquipmentByLocation, getBadEquipment, getEquipmentByManufacturer, getAvailableEquipmentByCategory} from '../../data/reports.js';
router
  .route('/')
  .get(async (req, res) => {
    try {
      let hRL = false;
      const allEquipment = await getAllEquipment();
      const equipmentByCategory = await getEquipmentByCategory();
      const equipmentByCondition = await getEquipmentByCondition();
      const equipmentByLocation = await getEquipmentByLocation();
      const availableEquipmentByCategory = await getAvailableEquipmentByCategory();
      const badEquipment = await getBadEquipment();
      const equipmentByManufacturer = await getEquipmentByManufacturer();
      const loanCollection = await loans();
      const allLoans = await loanCollection.find({}).toArray();
      const returnLoan = await loanCollection.find({status: 'returned'}).toArray();
      let outCount=0;
      for(let item of allEquipment){
        if(item.status === 'checkedOut'){
          outCount++;
        }
      }
      let availableCount=0;
      for(let item of allEquipment){
        if(item.status === 'available'){
          availableCount++;
        }
      }
      let retiredCount=0;
      for(let retired of allEquipment){
        if(retired.status === 'retired'){
          retiredCount++;
        }
      }
      let outOfServiceCount=0;
      for(let outOfService of allEquipment){
        if(outOfService.status === 'outOfService'){
          outOfServiceCount++;
        }
      }
      let onOfferCount=0;
      for(let onOffer of allEquipment){
        if(onOffer.status === 'onOffer'){
          onOfferCount++;
        }
      }
      let averageLoanDuration=0;
      let averageRenewals=0;
      if(returnLoan.length === 0) {
        averageLoanDuration = 0;
      }
      else{
        hRL=true;
        let totalLoanDuration = 0;
        for (let loan of returnLoan) {
          totalLoanDuration += loan.returnedAt - loan.issuedAt;
        }
        averageLoanDuration = totalLoanDuration / returnLoan.length / (24 * 60 * 60 * 1000);
      }
      if(allLoans.length === 0) {
        averageRenewals = 0;
      }
      else{
        let totalRenewals = 0;
        for (const loan of allLoans) {
          totalRenewals += loan.renewals.length;
        }
        averageRenewals = totalRenewals / allLoans.length;
      }
      let overdueLoans = await getOverdueLoans();
      let overdueByEquipment = [];
      for (const loan of overdueLoans) {
        let found = false;
        for (const item of overdueByEquipment) {
          if (item.id === loan.equipmentId.toString()) {
            item.count++;
            found = true;
            break;
          }
        }
        if (!found) {
          overdueByEquipment.push({
            id: loan.equipmentId.toString(),
            name: loan.item.name,
            count: 1
          });
        }
      }
      let overdueByUser = [];
      for (const loan of overdueLoans) {
        let found = false;
        for (const user of overdueByUser) {
          if (user.id === loan.userId.toString()) {
            user.count++;
            found = true;
            break;
          }
        }
        if (!found) {
          overdueByUser.push({
            id: loan.userId.toString(),
            username: `${loan.borrower.firstName} ${loan.borrower.lastName}`,
            count: 1
          });
        }
      }
      let requestStats = await getEquipmentRequestStats();
      let mostRequested = requestStats.find(item => item.count > 0);
      let leastRequested;
      if (mostRequested === undefined) {
        mostRequested = {
          name: 'No requests yet',
          count: 0
        };
        leastRequested = {
          name: 'No requests yet',
          count: 0
        };
      } else {
        leastRequested = requestStats[requestStats.length - 1];
      }
      res.render('adminReports', {
        title: 'Administrator Reports',
        stylesheet: 'adminReports.css',
        mostRequested: mostRequested,
        leastRequested: leastRequested,
        averageLoanDuration: averageLoanDuration,
        averageRenewals: averageRenewals,
        overdueByEquipment: overdueByEquipment,
        overdueByUser: overdueByUser,
        outCount: outCount,
        availableCount: availableCount,
        retiredCount: retiredCount,
        outOfServiceCount: outOfServiceCount,
        onOfferCount: onOfferCount,
        equipmentByCategory: equipmentByCategory,
        equipmentByCondition: equipmentByCondition,
        equipmentByLocation: equipmentByLocation,
        badEquipment: badEquipment,
        equipmentByManufacturer: equipmentByManufacturer,
        availableEquipmentByCategory: availableEquipmentByCategory,
        hRL: hRL
      });
    } catch (e) {
      res.status(500).render('error', {
        title: 'Error',
        stylesheet: 'error.css',
        code: 500,
        message: 'Unable to load administrator reports.'
      });
    }
  });
export default router;