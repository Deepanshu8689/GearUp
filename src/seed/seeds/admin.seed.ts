import { Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DbService } from 'src/db/db.service';

export async function createAdmin(model:DbService) {
    const email = 'admin@gmail.com';
    let admin: any = await model.admin.findOne({ email: email });

    if (!admin) {
      const default_password = 'Admin@#123';
      const password = await bcrypt.hash(default_password, 10);
      const saveData = {
        name: 'supersssssssss admin',
        image: null,
        email: 'admin@gmail.com',
        password: password,
        roles: [],
        superAdmin: true,
      };
      await model.admin.create(saveData);
      Logger.log(`Super admin created successfully  :${email}`)
    }
    Logger.log(`Admin already created!`)
  }
