import {Router} from 'express';
const router = Router();

// extra 3, reports and statistics. part c
// add your routes above the export. already mounted at /admin/reports in routes/index.js

router
  .route('/')
  .get(async (req, res) => {
    try {

        //CHANGE
        const mostRequested = {
  name: 'MacBook Pro 14',
  count: 12
};

const leastRequested = {
  name: 'Epson PowerLite',
  count: 2
};

const averageLoanDuration = 10.5;
const averageRenewals = 1.4;

const overdueByEquipment = [
  {
    name: 'ThinkPad X1 Carbon',
    count: 3
  },
  {
    name: 'Dell XPS 15',
    count: 1
  }
];

const overdueByUser = [
  {
    username: 'student1',
    count: 2
  },
  {
    username: 'student2',
    count: 1
  },
  {
    username: 'student3',
    count: 1
  }
];

const outCount = 5;
const availableCount = 8;
const retiredCount = 2;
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
        retiredCount: retiredCount
      });
    } catch (e) {
      res.status(500).json({error: e});
      console.error(e);
    }
  });
export default router;
