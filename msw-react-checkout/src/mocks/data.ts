import type { Order, OrderStatus, User } from '../api/types'

export const demoUser: User = {
  id: 'usr_4821',
  name: 'Maya Chen',
  email: 'maya.chen@northwind.example',
  company: 'Northwind Supply',
}

const customers: Array<[string, string]> = [
  ['Elin Lindqvist', 'elin@fjordlabs.example'],
  ['Marcus Holm', 'marcus@holmdesign.example'],
  ['Priya Raman', 'priya@lumen-health.example'],
  ['Jonas Berg', 'jonas@bergbikes.example'],
  ['Aisha Okafor', 'aisha@okafor-legal.example'],
  ['Tomás Ruiz', 'tomas@ruizcafe.example'],
  ['Sofia Nilsson', 'sofia@nordwear.example'],
  ['Daniel Park', 'daniel@parkstudio.example'],
]

const statuses: OrderStatus[] = ['processing', 'shipped', 'delivered', 'pending', 'shipped', 'delivered', 'cancelled']

/** 23 deterministic orders: enough for four pages of six. */
export const orders: Order[] = Array.from({ length: 23 }, (_, index) => {
  const [customer, email] = customers[index % customers.length]
  const day = 26 - index
  return {
    id: `NW-${10423 - index}`,
    customer,
    email,
    placedAt: new Date(Date.UTC(2026, 10, Math.max(day, 1) , 9 + (index % 8), (index * 7) % 60)).toISOString(),
    items: 1 + ((index * 3) % 5),
    total: Math.round((59 + ((index * 137.35) % 900)) * 100) / 100,
    status: statuses[index % statuses.length],
  }
})

/** Stock levels the checkout handler checks against (all in stock by default). */
export const inventory: Record<string, number> = {
  'NW-KBD-01': 42,
  'NW-HDPHN-02': 7,
  'NW-DOCK-03': 120,
}

export const prices: Record<string, number> = {
  'NW-KBD-01': 129,
  'NW-HDPHN-02': 249,
  'NW-DOCK-03': 89,
}
