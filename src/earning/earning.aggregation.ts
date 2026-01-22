export class EarningAggregation {
  async Todaymatch(match: any) {
    try {
      const today = new Date();
      const startOfToday = new Date(today.setHours(0, 0, 0, 0))

      const startOfTodayhmili = startOfToday.getTime();
      console.log(startOfTodayhmili);
      return {
        $match: { created_at: { $gte: startOfTodayhmili }, ...match }
      }
    } catch (error) {
      console.log("error", error);
      throw error;


    }
  }

  async Weekmatch(match: any) {
    try {
      const today = new Date();
      const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
      startOfWeek.setHours(0, 0, 0, 0);
      const startOfWeekMillis = startOfWeek.getTime();
      return {
        $match: { created_at: { $gte: startOfWeekMillis }, ...match }
      }

    } catch (error) {
      console.log("error", error);
      throw error;


    }
  }

  async monthmatch(match: any) {
    try {
      const today = new Date();
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      startOfMonth.setHours(0, 0, 0, 0);
      const startOfMonthmili = startOfMonth.getTime();
      console.log("month", startOfMonthmili);

      return {
        $match: { created_at: { $gte: startOfMonthmili }, ...match }
      }

    } catch (error) {
      console.log("error", error);
      throw error;


    }
  }

  async Yearmatch(match: any) {
    try {
      const today = new Date();
      const startOfYear = new Date(today.getFullYear(), 0, 1);
      startOfYear.setHours(0, 0, 0, 0);
      const startOfYearMilli = startOfYear.getTime();
      console.log("year", startOfYearMilli);

      return {
        $match: { created_at: { $gte: startOfYearMilli }, ...match }
      };
    } catch (error) {
      console.log("error", error);
      throw error;
    }
  }




  async DateFilterMatch(start_date, end_date, match: any) {
    try {
      console.log("d", start_date);
      console.log("d", end_date);
      return {
        $match: {
          created_at: {
            $gte: start_date,
            $lte: end_date
          }, ...match
        }
      }

    } catch (error) {
      console.log("error", error);

    }
  }


  async bookingIdLoopup() {
    return {
      $lookup: {
        from: 'bookings',
        let: { booking_id: '$booking_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$_id', '$$booking_id'] }

                ]
              }
            }
          },
          {
            $project: {
              booking_id: 1,


            }
          }
        ],
        as: 'booking'
      }
    };
  }



  async project() {
    return {
      $project: {
        amount: 1,
        payout_amount: 1,
        commision_amount: 1,
        created_at: 1,
        booking: 1,
        // totalEarned:1
      }
    }
  }

  async face_set(option) {
    try {
      return {
        $facet: {
          count: [
            {
              $count: "count"
            },
          ],


          total_earning: [
            {
              $group: {
                _id: null,
                total_earning: { $sum: "$commision_amount" }
              }
            },
            {
              $project: {
                total_earning: { $round: ["$total_earning", 2] }
              }
            }
          ],






          data: [
            {
              $sort: {
                _id: -1 as 1 | -1
              }
            },
            {
              $skip: option.skip
            },
            {
              $limit: option.limit
            }
          ]
        }
      }
    } catch (error) {

    }
  }

  // async totalEarnedAmountfield(){
  //   return{
  //     $addFields: {
  //      totalEarned: { $sum: '$commision_amount' }
  //       }
  // }
  // }
}