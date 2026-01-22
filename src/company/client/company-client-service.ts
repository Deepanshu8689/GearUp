import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DbService } from 'src/db/db.service';
import { CreateCompanyClientDto, ListCompanyRiderDto } from '../dto/update-company.dto';

@Injectable()
export class CompanyClientService {
    constructor(
        private readonly model: DbService,
    ) { }

    private async createClientId(companyId: string): Promise<string> {
        const lastClient = await this.model.CompanyClientModel
            .findOne({ company_id: companyId })
            .sort({ _id: -1 })
            .select({ client_id: 1, _id: 0 })
            .lean();

        const nextNumber = lastClient?.client_id
            ? Number(lastClient.client_id.replace('CL-', '')) + 1
            : 1;

        return `CL-${nextNumber.toString().padStart(4, '0')}`;
    }

    async create(dto: CreateCompanyClientDto, companyId: string) {
        try {

            if (dto.email) {
                const existingClient = await this.model.CompanyClientModel.findOne({
                    email: dto.email,
                    company_id: companyId,
                    is_deleted: false,
                });

                if (existingClient) {
                    return { message: "Client with this email already exists", data: {} };
                }
            }

            if (dto.phone) {
                const existingClient = await this.model.CompanyClientModel.findOne({
                    phone: dto.phone,
                    company_id: companyId,
                    is_deleted: false,
                });

                if (existingClient) {
                    return { message: "Client with this phone already exists", data: {} };
                }
            }

            const data = await this.model.CompanyClientModel.create({
                ...dto,
                company_id: new Types.ObjectId(companyId),
                client_id: await this.createClientId(companyId),
            });

            return { message: "Client created successfully", data };
        } catch (error) {
            return { message: error.message, data: {} };
        }
    }

    async update(id: string, dto: CreateCompanyClientDto, companyId: string) {
        try {
            const data = await this.model.CompanyClientModel.findOneAndUpdate(
                { _id: id, company_id: companyId, is_deleted: false },
                dto,
                { new: true }
            );

            if (!data) return { message: "Client not found", data: {} };

            return { message: "Client updated successfully", data };
        } catch (error) {
            return { message: error.message, data: {} };
        }
    }

    async list(companyId: string, dto: ListCompanyRiderDto) {
        try {
            const { search, page, limit } = dto
            const skip = (page - 1) * limit;

            let query: any = {
                company_id: companyId,
                is_deleted: false,
            };

            if (search) {
                query.$or = [
                    { name: { $regex: search, $options: "i" } },
                    { email: { $regex: search, $options: "i" } },
                    { phone: { $regex: search, $options: "i" } },
                ];
            }

            const list = await this.model.CompanyClientModel
                .find(query)
                .skip(skip)
                .limit(limit)
                .sort({ created_at: -1 });

            const total = await this.model.CompanyClientModel.countDocuments(query);

            return {
                message: "Client list fetched successfully",
                data: list,
                pagination: {
                    total,
                    page: Number(page),
                    limit: Number(limit),
                    totalPages: Math.ceil(total / limit),
                }
            };

        } catch (error) {
            return { message: error.message, data: [] };
        }
    }

    async getClientById(id: string) {
        try {
            const data = await this.model.CompanyClientModel.findOne({
                _id: new Types.ObjectId(id),
                is_deleted: false,
            }).lean();

            if (!data) {
                throw new HttpException(
                    {
                        error_code: "CLIENT_NOT_FOUND",
                        error_description: "Client does not exist."
                    },
                    HttpStatus.BAD_REQUEST
                );
            }
            return {
                message: "Client found successfully",
                data: data
            };

        } catch (error) {
            throw error;
        }
    }

    async changeStatus(id: string, status: 'ACTIVE' | 'INACTIVE', companyId: string) {
        try {
            const data = await this.model.CompanyClientModel.findOneAndUpdate(
                { _id: id, company_id: companyId, is_deleted: false },
                { status },
                { new: true }
            );

            if (!data) return { message: "Client not found", data: {} };

            return { message: "Status updated successfully", data };
        } catch (error) {
            return { message: error.message, data: {} };
        }
    }

    async delete(id: string, companyId: string) {
        try {
            const data = await this.model.CompanyClientModel.findOneAndUpdate(
                { _id: id, company_id: companyId, is_deleted: false },
                { is_deleted: true, status: "DELETED" },
                { new: true }
            );

            if (!data) return { message: "Client not found", data: {} };

            return { message: "Client deleted successfully", data };
        } catch (error) {
            return { message: error.message, data: {} };
        }
    }
}
