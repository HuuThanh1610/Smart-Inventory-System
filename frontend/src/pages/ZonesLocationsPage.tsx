import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, message } from "antd";
import { useEffect, useState } from "react";
import { bulkCreateLocations, createLocation, deleteLocation, listLocations, updateLocation } from "../api/locations";
import { createZone, deleteZone, listZones, updateZone } from "../api/zones";
import { extractError } from "../api/http";
import { PageHeader } from "../components/PageHeader";
import { StatusTag } from "../components/StatusTag";
import { WarehouseEmpty } from "../components/WarehouseEmpty";
import { useAuthStore } from "../store/auth-store";
import type { Location, LocationStatus, Zone, ZoneType } from "../types/api";

const zoneTypes: ZoneType[] = ["RECEIVING", "STORAGE", "PACKING", "SHIPPING", "QUARANTINE"];

export function ZonesLocationsPage() {
  const warehouseId = useAuthStore((state) => state.selectedWarehouseId);
  const role = useAuthStore((state) => state.user?.role);
  const canEdit = role === "SUPER_ADMIN" || role === "WAREHOUSE_MANAGER";
  const [zones, setZones] = useState<Zone[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>();
  const [loadingZones, setLoadingZones] = useState(false);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [zoneModal, setZoneModal] = useState(false);
  const [locationModal, setLocationModal] = useState(false);
  const [bulkModal, setBulkModal] = useState(false);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);
  const [zoneForm] = Form.useForm();
  const [locationForm] = Form.useForm();
  const [bulkForm] = Form.useForm();

  async function loadZones() {
    if (!warehouseId) return;
    setLoadingZones(true);
    try {
      const data = await listZones(warehouseId, { size: 100 });
      setZones(data.items);
    } catch (error) {
      message.error(extractError(error, "Không tải được zone"));
    } finally {
      setLoadingZones(false);
    }
  }

  async function loadLocations(zoneId?: string) {
    if (!warehouseId) return;
    setLoadingLocations(true);
    try {
      const data = await listLocations(warehouseId, { zoneId, size: 100 });
      setLocations(data.items);
    } catch (error) {
      message.error(extractError(error, "Không tải được location"));
    } finally {
      setLoadingLocations(false);
    }
  }

  useEffect(() => {
    void loadZones();
    void loadLocations();
    setSelectedZoneId(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseId]);

  if (!warehouseId) {
    return <WarehouseEmpty action="quản lý zone/location" />;
  }

  return (
    <section className="space-y-8">
      <div>
        <PageHeader
          title="Zones"
          description="Dữ liệu luôn theo kho đang chọn trên Topbar."
          extra={
            canEdit ? (
              <Button
                type="primary"
                onClick={() => {
                  setEditingZone(null);
                  zoneForm.resetFields();
                  zoneForm.setFieldsValue({ status: "ACTIVE", type: "STORAGE" });
                  setZoneModal(true);
                }}
              >
                Thêm zone
              </Button>
            ) : null
          }
        />
        <Table
          rowKey="id"
          loading={loadingZones}
          dataSource={zones}
          pagination={false}
          rowClassName={(record) => (record.id === selectedZoneId ? "bg-[var(--surface)]" : "")}
          onRow={(record) => ({
            onClick: () => {
              const next = record.id === selectedZoneId ? undefined : record.id;
              setSelectedZoneId(next);
              void loadLocations(next);
            },
          })}
          columns={[
            { title: "Mã", dataIndex: "code", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Tên", dataIndex: "name" },
            { title: "Loại", dataIndex: "type" },
            {
              title: "Trạng thái",
              dataIndex: "status",
              render: (status: string) => <StatusTag status={status} />,
            },
            {
              title: "",
              render: (_, record) =>
                canEdit ? (
                  <Space>
                    <Button
                      size="small"
                      onClick={(event) => {
                        event.stopPropagation();
                        setEditingZone(record);
                        zoneForm.setFieldsValue(record);
                        setZoneModal(true);
                      }}
                    >
                      Sửa
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={async (event) => {
                        event.stopPropagation();
                        try {
                          await deleteZone(warehouseId, record.id);
                          message.success("Đã xóa zone");
                          void loadZones();
                        } catch (error) {
                          message.error(extractError(error, "Không xóa được zone"));
                        }
                      }}
                    >
                      Xóa
                    </Button>
                  </Space>
                ) : null,
            },
          ]}
        />
      </div>

      <div>
        <PageHeader
          title="Locations"
          description={
            selectedZoneId
              ? `Đang lọc zone ${zones.find((z) => z.id === selectedZoneId)?.code ?? ""}`
              : "Tất cả bin trong kho đang chọn. Bấm một zone để lọc."
          }
          extra={
            canEdit ? (
              <Space>
                <Button
                  onClick={() => {
                    bulkForm.resetFields();
                    bulkForm.setFieldsValue({ shelfCount: 1, binCount: 4, zoneId: selectedZoneId });
                    setBulkModal(true);
                  }}
                >
                  Tạo hàng loạt
                </Button>
                <Button
                  type="primary"
                  onClick={() => {
                    setEditingLocation(null);
                    locationForm.resetFields();
                    locationForm.setFieldsValue({ status: "AVAILABLE", zoneId: selectedZoneId });
                    setLocationModal(true);
                  }}
                >
                  Thêm location
                </Button>
              </Space>
            ) : null
          }
        />
        <Table
          rowKey="id"
          loading={loadingLocations}
          dataSource={locations}
          pagination={{ pageSize: 12 }}
          columns={[
            { title: "Mã", dataIndex: "code", render: (v: string) => <span className="font-mono">{v}</span> },
            { title: "Zone", dataIndex: "zoneCode" },
            { title: "Aisle", dataIndex: "aisle" },
            { title: "Rack", dataIndex: "rack" },
            { title: "Shelf", dataIndex: "shelf" },
            { title: "Bin", dataIndex: "bin" },
            { title: "Max", dataIndex: "maxCapacity" },
            {
              title: "Status",
              dataIndex: "status",
              render: (status: LocationStatus) => <StatusTag status={status} />,
            },
            {
              title: "",
              render: (_, record) =>
                canEdit ? (
                  <Space>
                    <Button
                      size="small"
                      onClick={() => {
                        setEditingLocation(record);
                        locationForm.setFieldsValue(record);
                        setLocationModal(true);
                      }}
                    >
                      Sửa
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={async () => {
                        try {
                          await deleteLocation(warehouseId, record.id);
                          message.success("Đã xóa location");
                          void loadLocations(selectedZoneId);
                        } catch (error) {
                          message.error(extractError(error, "Không xóa được location"));
                        }
                      }}
                    >
                      Xóa
                    </Button>
                  </Space>
                ) : null,
            },
          ]}
        />
      </div>

      <Modal
        title={editingZone ? "Sửa zone" : "Thêm zone"}
        open={zoneModal}
        onCancel={() => setZoneModal(false)}
        onOk={() => zoneForm.submit()}
        destroyOnClose
      >
        <Form
          form={zoneForm}
          layout="vertical"
          onFinish={async (values) => {
            try {
              if (editingZone) {
                await updateZone(warehouseId, editingZone.id, values);
                message.success("Đã cập nhật zone");
              } else {
                await createZone(warehouseId, values);
                message.success("Đã tạo zone");
              }
              setZoneModal(false);
              void loadZones();
            } catch (error) {
              message.error(extractError(error, "Không lưu được zone"));
            }
          }}
        >
          <Form.Item name="code" label="Mã" rules={[{ required: true }]}>
            <Input className="font-mono" />
          </Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="type" label="Loại" rules={[{ required: true }]}>
            <Select options={zoneTypes.map((type) => ({ value: type, label: type }))} />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
            <Select options={[{ value: "ACTIVE" }, { value: "INACTIVE" }]} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingLocation ? "Sửa location" : "Thêm location"}
        open={locationModal}
        onCancel={() => setLocationModal(false)}
        onOk={() => locationForm.submit()}
        destroyOnClose
      >
        <Form
          form={locationForm}
          layout="vertical"
          onFinish={async (values) => {
            try {
              if (editingLocation) {
                await updateLocation(warehouseId, editingLocation.id, values);
                message.success("Đã cập nhật location");
              } else {
                await createLocation(warehouseId, values);
                message.success("Đã tạo location");
              }
              setLocationModal(false);
              void loadLocations(selectedZoneId);
            } catch (error) {
              message.error(extractError(error, "Không lưu được location"));
            }
          }}
        >
          <Form.Item name="zoneId" label="Zone" rules={[{ required: true }]}>
            <Select options={zones.map((zone) => ({ value: zone.id, label: `${zone.code} · ${zone.name}` }))} />
          </Form.Item>
          <Form.Item name="code" label="Mã" rules={[{ required: true }]}>
            <Input className="font-mono" />
          </Form.Item>
          <Space className="w-full" size="middle">
            <Form.Item name="aisle" label="Aisle">
              <Input />
            </Form.Item>
            <Form.Item name="rack" label="Rack">
              <Input />
            </Form.Item>
            <Form.Item name="shelf" label="Shelf">
              <Input />
            </Form.Item>
            <Form.Item name="bin" label="Bin">
              <Input />
            </Form.Item>
          </Space>
          <Form.Item name="maxCapacity" label="Max capacity">
            <InputNumber className="w-full" min={0} />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
            <Select options={[{ value: "AVAILABLE" }, { value: "FULL" }, { value: "LOCKED" }]} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Tạo location theo Aisle-Rack-Shelf-Bin"
        open={bulkModal}
        onCancel={() => setBulkModal(false)}
        onOk={() => bulkForm.submit()}
        destroyOnClose
      >
        <Form
          form={bulkForm}
          layout="vertical"
          onFinish={async (values) => {
            try {
              const created = await bulkCreateLocations(warehouseId, values);
              message.success(`Đã tạo ${created.length} location`);
              setBulkModal(false);
              void loadLocations(selectedZoneId);
            } catch (error) {
              message.error(extractError(error, "Không tạo hàng loạt được"));
            }
          }}
        >
          <Form.Item name="zoneId" label="Zone" rules={[{ required: true }]}>
            <Select options={zones.map((zone) => ({ value: zone.id, label: `${zone.code} · ${zone.name}` }))} />
          </Form.Item>
          <Form.Item name="aisle" label="Aisle" rules={[{ required: true }]}>
            <Input placeholder="02" />
          </Form.Item>
          <Form.Item name="rack" label="Rack" rules={[{ required: true }]}>
            <Input placeholder="01" />
          </Form.Item>
          <Form.Item name="shelfCount" label="Số shelf" rules={[{ required: true }]}>
            <InputNumber min={1} max={20} className="w-full" />
          </Form.Item>
          <Form.Item name="binCount" label="Số bin / shelf" rules={[{ required: true }]}>
            <InputNumber min={1} max={30} className="w-full" />
          </Form.Item>
          <Form.Item name="maxCapacity" label="Max capacity">
            <InputNumber min={0} className="w-full" />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
