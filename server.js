const express = require('express');
const crypto = require('crypto');
const path = require('path');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const CATALOG = {
  single: {name:'Single', price:3499, compareAt:4900, units:1},
  duo: {name:'Duo', price:6298, compareAt:9800, units:2},
  room: {name:'Room Set', price:8607, compareAt:14700, units:3}
};
const VALID_LENSES = new Set(['Lens-10-B','Lens-10-A','Lens-8-C','Lens-12-D']);
const PROMOS = { HOLIDAY10:{type:'percent',value:10,min:5000}, TREE5:{type:'fixed',value:500,min:3000} };
const orders = new Map();
const idempotency = new Map();
const cents = n => Math.round(Number(n) || 0);

app.get('/api/catalog', (req,res) => res.json({catalog:CATALOG, promoCodes:Object.keys(PROMOS)}));

app.post('/api/checkout', (req,res) => {
  const key = req.get('Idempotency-Key');
  if (!key) return res.status(400).json({error:'Missing idempotency key.'});
  if (idempotency.has(key)) return res.json(idempotency.get(key));
  const {items, customer, paymentMethod, promoCode, demoMode=true, demoResult='success'} = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({error:'Your cart is empty.'});
  const required = ['fullName','email','address','city','postalCode','country'];
  for (const field of required) if (!customer?.[field]?.trim()) return res.status(400).json({error:`Please provide ${field}.`});
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) return res.status(400).json({error:'Please enter a valid email address.'});
  if (!['card','paypal','wallet'].includes(paymentMethod)) return res.status(400).json({error:'Choose a payment method.'});

  let subtotal=0, compareAt=0;
  const normalized=[];
  for (const item of items) {
    const tier=CATALOG[item.tier], qty=Math.max(1,Math.min(20,parseInt(item.quantity,10)||1));
    if (!tier) return res.status(400).json({error:'Unknown bundle.'});
    const lenses=Array.isArray(item.lenses)?item.lenses:[];
    if (lenses.some(x=>!VALID_LENSES.has(x))) return res.status(400).json({error:'Invalid lens selection.'});
    subtotal += tier.price*qty;
    compareAt += tier.compareAt*qty;
    normalized.push({tier:item.tier,name:tier.name,quantity:qty,unitPrice:tier.price,compareAt:tier.compareAt,lenses:lenses.slice(0,tier.units)});
  }
  let promoDiscount=0;
  if (promoCode) {
    const promo=PROMOS[String(promoCode).toUpperCase()];
    if (!promo) return res.status(400).json({error:'That discount code is invalid or expired.'});
    if (subtotal < promo.min) return res.status(400).json({error:`This code requires a $${(promo.min/100).toFixed(2)} minimum.`});
    promoDiscount=promo.type==='percent'?Math.round(subtotal*promo.value/100):Math.min(subtotal,promo.value);
  }
  const bundleDiscount=Math.max(0,compareAt-subtotal);
  const shipping=0;
  const taxable=Math.max(0,subtotal-promoDiscount);
  const tax=0; // Configure tax rules for your selling jurisdiction before going live.
  const total=taxable+shipping+tax;
  if (demoMode && demoResult==='declined') return res.status(402).json({status:'FAILED',error:'Demo payment declined. No payment was taken.'});
  if (demoMode && demoResult==='validation') return res.status(400).json({error:'Demo validation error: payment details could not be verified.'});

  const orderId='GT-'+Date.now().toString(36).toUpperCase()+'-'+crypto.randomBytes(3).toString('hex').toUpperCase();
  const order={orderId,status:demoMode?'PAID':'PENDING_PAYMENT',createdAt:new Date().toISOString(),customer:{fullName:customer.fullName,email:customer.email},items:normalized,subtotal,bundleDiscount,promoDiscount,shipping,tax,total,currency:'USD',paymentMethod,mode:demoMode?'DEMO':'LIVE_PROVIDER_PLACEHOLDER'};
  orders.set(orderId,order);
  const result={success:true,order};
  idempotency.set(key,result);
  res.status(201).json(result);
});

app.post('/api/webhooks/payment-confirmation', (req,res) => {
  // Production: verify provider signature before accepting this event.
  const {orderId,event}=req.body||{};
  const order=orders.get(orderId);
  if (!order) return res.status(404).json({error:'Order not found.'});
  const transitions={payment_succeeded:'PAID',payment_failed:'FAILED',payment_cancelled:'CANCELLED',payment_refunded:'REFUNDED'};
  if (!transitions[event]) return res.status(400).json({error:'Unsupported event.'});
  order.status=transitions[event]; orders.set(orderId,order);
  res.json({received:true,status:order.status});
});

app.get('/api/orders/:id',(req,res)=>{
  const order=orders.get(req.params.id);
  if(!order) return res.status(404).json({error:'Order not found.'});
  res.json({order});
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`Glimmer Tree running at http://localhost:${port}`));
