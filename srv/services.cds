using { sap.capire.incidents as my } from '../db/schema';

/**
 * Service used by support personell, i.e. the incidents' 'processors'.
 */
service ProcessorService {
    @cds.redirection.target: true
    entity Incidents as projection on my.Incidents ;

    @readonly
    entity Customers as projection on my.Customers;

    @readonly
    entity ListOfIncidents as projection on my.ListOfIncidents;

    entity Comments as projection on my.Comments;

    entity Items as projection on my.Items;

    function getItemsByQuantity(quantity: Integer) returns many Items;

    function getOrders() returns LargeString;
    function openGoogle() returns LargeString;

}

/**
 * Service used by administrators to manage customers and incidents.
 */
service AdminService {
    entity Customers as projection on my.Customers;
    entity Incidents as projection on my.Incidents;
    entity Comments as projection on my.Comments;
    }

annotate ProcessorService.Incidents with @odata.draft.enabled;

annotate ProcessorService with @(requires: 'support');
annotate AdminService with @(requires: 'admin');