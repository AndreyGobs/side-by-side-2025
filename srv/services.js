const cds = require('@sap/cds');
const { retrieveJwt } = require('@sap-cloud-sdk/connectivity')
const { executeHttpRequest } = require('@sap-cloud-sdk/http-client')

class ProcessorService extends cds.ApplicationService {
  /** Registering custom event handlers */
  async init() {
    this.before("UPDATE", "Incidents", (req) => this.onUpdate(req));
    this.before("CREATE", "Incidents", (req) => this.changeUrgencyDueToSubject(req.data));

    this.on('READ', 'Customers', (req) => this.onCustomerRead(req));
    this.on(['CREATE','UPDATE'], 'Incidents', (req, next) => this.onCustomerCache(req, next));
    this.S4bupa = await cds.connect.to('API_BUSINESS_PARTNER');
    this.remoteService = await cds.connect.to('RemoteService');
    // const northwind = await cds.connect.to('northwind');

    this.on('getOrders', async () => {
      const result = await northwind.get('/Orders')
      return result.value
    });

    this.on('getItemsByQuantity', (req) => this.onGetItemsByQuantity(req));
    this.on('createItem', (req) => this.createItem(req));

    return super.init();
  }

  changeUrgencyDueToSubject(data) {
    if (data) {
      const incidents = Array.isArray(data) ? data : [data];
      incidents.forEach((incident) => {
        if (incident.title?.toLowerCase().includes("urgent")) {
          incident.urgency = { code: "H", descr: "High" };
        }
      });
    }
  }

  /** Custom Validation */
  async onUpdate (req) {
    const customers = await cds.run(SELECT.from('sap.capire.incidents.Customers'));
    const { status_code } = await SELECT.one(req.subject, i => i.status_code).where({ID: req.data.ID})
        if (status_code === 'C')
      return req.reject(`Can't modify a closed incident`)
  }

  async onGetItemsByQuantity () {
    const { quantity } = req.data;
    const items = await cds.tx(req).run(
      SELECT.from('sap.capire.incidents.Items').where({ quantity })
    );
    return items;
  }

  async createItem (title, descr, quantity) {
    try {
  
      if (quantity > 100) {
        throw cds.error(400, 'Quantity cannot exceed 100');
      }

    const result = await cds.run(
      INSERT.into('sap.capire.incidents.Items').entries({
        title,
        descr,
        quantity
      })
    );

    return result;
    } catch (error) {
      throw cds.error(400, 'Error during createItem:', error);
    }
    
  }

  async onCustomerCache(req, next) {
    const { Customers } = this.entities;
    const newCustomerId = req.data.customer_ID;
    const result = await next();
    const { BusinessPartner } = this.remoteService.entities;
    if (newCustomerId && (newCustomerId !== "") && ((req.event == "CREATE") || (req.event == "UPDATE"))) {
      console.log('>> CREATE or UPDATE customer!');
      // Expands are required as the runtime does not support path expressions for remote services
      const customer = await this.S4bupa.run(SELECT.one(BusinessPartner, bp => {
        bp('*'),
          bp.addresses(address => {
            address('email', 'phoneNumber'),
              address.email(emails => {
                emails('email')
              }),
              address.phoneNumber(phoneNumber => {
                phoneNumber('phone')
              })
          })
      }).where({ ID: newCustomerId }));
  
      if(customer) {
        customer.email = customer.addresses[0]?.email[0]?.email;
        customer.phone = customer.addresses[0]?.phoneNumber[0]?.phone;
        delete customer.addresses;
        delete customer.name;
        await UPSERT.into(Customers).entries(customer);
      }
    }
    return result;
  }

  async onCustomerRead(req) {
    console.log('>> delegating to S4 service...', req.query);
    const top = parseInt(req._queryOptions?.$top) || 100;
    const skip = parseInt(req._queryOptions?.$skip) || 0;
  
    const { BusinessPartner } = this.remoteService.entities;
  
    // Expands are required as the runtime does not support path expressions for remote services
    let result = await this.S4bupa.run(SELECT.from(BusinessPartner, bp => {
      bp('*'),
        bp.addresses(address => {
          address('email'),
            address.email(emails => {
              emails('email');
            });
        })
    }).limit(top, skip));
  
    result = result.map((bp) => ({
      ID: bp.ID,
      name: bp.name,
      email: bp.addresses[0]?.email[0]?.email
    }));
  
    // Explicitly set $count so the values show up in the value help in the UI
    result.$count = 1000;
    console.log("after result", result);
    return result;
  }
}
module.exports = { ProcessorService }
