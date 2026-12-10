"use strict";
import { Attribute, Relation, Connection, Queue, RelationConnectionWrapper } from "./erClasses.ts";
import fs from "node:fs/promises";
import { resolve } from 'node:path';


const allowMultiConnections = true;
const allowRecursiveDistinctRelationBeta = true;

// const tableCreationEngineCharsetString: string = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
const tableCreationEngineCharsetString: string = "";

function colorString(text: string | undefined, r: number, g: number, b: number): string {
    return `\x1b[38;2;${r};${g};${b}m${text}\x1b[0m`;
}

// yeah i have no clue why it throws me a weird importation error. ill fix later tho
const Cardinality = {
    ONE_TO_ZERO: "ONE_TO_ZERO",
    ONE_TO_ZERO_NID: "ONE_TO_ZERO_NID",

    ZERO_TO_MANY_ZERO: "ZERO_TO_MANY_ZERO",
    ZERO_TO_MANY_ONE: "ZERO_TO_MANY_ONE",
    ONE_TO_MANY_ZERO: "ONE_TO_MANY_ZERO",
    ONE_TO_MANY_ONE: "ONE_TO_MANY_ONE",

    ZERO_TO_MANY_ZERO_NID: "ZERO_TO_MANY_ZERO_NID",
    ZERO_TO_MANY_ONE_NID: "ZERO_TO_MANY_ONE_NID",
    ONE_TO_MANY_ZERO_NID: "ONE_TO_MANY_ZERO_NID",
    ONE_TO_MANY_ONE_NID: "ONE_TO_MANY_ONE_NID",

    // MANY_ZERO_TO_MANY_ZERO:true,
    // MANY_ONE_TO_MANY_ZERO:true,
    // MANY_ZERO_TO_MANY_ONE:true,
    // MANY_ONE_TO_MANY_ONE:true,
    MANY_TO_MANY: "MANY_TO_MANY",

    SUPER_TO_SUBTYPE: "SUPER_TO_SUBTYPE"
};

function setSubtypeRelationConnection(supertype: Relation, subtype: Relation, connectionType: string) {
    supertype.getPrimaryKeys().forEach(key => {
        let subTypeKeyAttribute = new Attribute(key.name, true, true, supertype, false);
        if (key.datatype) { // new code to handle datatypes
            let datatype = key.datatype;
            if (datatype.includes("AUTO_INCREMENT")) {
                datatype = datatype.replace(" AUTO_INCREMENT", "");
            }
            console.log(`${key.name} in ${supertype.name} -> ${subtype.name}.`);
            subTypeKeyAttribute.setDatatype(datatype);
        } else {
            console.log(`${key.name} in ${supertype.name} has no datatype.`);
        }
        if (key.recursiveAttributeName) {
            subTypeKeyAttribute.setRecursiveName(key.recursiveAttributeName);
        }
        subtype.addAttribute(subTypeKeyAttribute); // transfers the PKS over and makes them FKS as well.
        subtype.addMustExistInConnection(supertype, key.name, "null", Cardinality.SUPER_TO_SUBTYPE); // creates MEI connection
    });
    subtype.setInheritedFrom(supertype);
    subtype.setSubType(true);
}

function setOneToManyConnectionOLD(relation1: Relation, relation2: Relation, ignoreForeignKeys: boolean = false, isIdentifying: boolean = true, manyToMany: boolean = false, needsNotNull: boolean = false, connectionType: string) {
    let recursive = false;
    if (relation1 === relation2) {
        recursive = true;
    }
    relation1.getPrimaryKeys().forEach(key => {
        if (ignoreForeignKeys) { // if ignoring foreign keys
            if (key.isForeignKey() && !relation1.isSubType()) { // needs to inherit PKS from a subtype.
                return;
            }
        }
        let keyName = key.name;
        let pkBoolean = false;

        // 5/15/26 recursion thing and added the && check
        if (relation2.getAttribute(keyName) && !recursive) {
            if (allowRecursiveDistinctRelationBeta) {
                // 5/17/26 added this check here due to weird subtyping stuff
                if (!relation1.getAttribute(keyName)) {
                    keyName = keyName + "_" + relation1.name.toLowerCase();
                }
            } else {
                throw new Error("Error. Major error happened, or Recursive Relationships with Distinct Relations is not enabled.");
            }
        }

        if (recursive) {
            // 5/14/26 new addition for custom recursive attribute names
            if (key.recursiveAttributeName) {
                keyName = key.recursiveAttributeName;
            } else {
                keyName = relation1.name.toLowerCase() + "_" + keyName;
            }
            pkBoolean = false;
        }
        if (!isIdentifying) {
            pkBoolean = false;
        }

        if (relation1.isSubType() && !recursive) { // NEW ADDITION FOR SUBTYPE STUFF
            keyName = relation1.name.toLowerCase() + "_" + keyName;
            // 5/16/25 i commented this pk boolean thing out because it was breaking MtM connections w/ subtypes
            // 5/16/25 LATER: revert
            pkBoolean = false;
            // 5/16/25 associative entity check???
            if (!relation2.isSubType() && relation2.weak && relation2.isAssociativeEntity) {
                pkBoolean = true;
            }
        }


        // 5/16/25 moved MtM check here due to issues with conflicting items above
        if (manyToMany) {
            pkBoolean = true;
        }


        // 5/14/26 new code to handle multi-connections A |--{ B, A |--{ B
        let duplicate_pk_connections = 0;
        relation2.mustExistIn.forEach(connection => {
            if (connection.mainPKNameRecursive === key.name) {
                duplicate_pk_connections++;
            }
        });

        if (duplicate_pk_connections > 0) {
            if (allowMultiConnections) {
                keyName += "_" + (duplicate_pk_connections + 1);
            } else { // 5/15/26 new code to handle multi-connections 
                throw new Error("Multi connection is not enabled. Enable the constant allowMultiConnections at the top of this file.");
            }
        }

        if (relation2.weak === true && !relation1.isSubType()) { // new code to handle set weak entities || 5/16/25 edited so that subtype relationships cannot make PKS.
            // console.log(colorString(`triggered by ${relation1.name} -> ${relation2.name}`,255,0,0))
            pkBoolean = true;
        }

        let foreignKey = new Attribute(keyName, pkBoolean, true, relation1, false); // forced (TRUE) for now

        if (key.datatype) { // new code to handle datatypes
            let datatype = key.datatype;
            if (datatype.includes("AUTO_INCREMENT")) {
                datatype = datatype.replace(" AUTO_INCREMENT", "");
            }
            console.log(`${key.name} in ${relation1.name} -> ${relation2.name}.`);
            foreignKey.setDatatype(datatype);
        } else {
            console.log(`${key.name} in ${relation1.name} has no datatype.`);
        }

        if (needsNotNull) { // new code to handle NOT NULL FK
            console.log(relation1.name + " -> " + relation2.name + ": putting not null");
            foreignKey.setForeignKeyNotNull(true);
        }

        relation2.addAttribute(foreignKey);
        relation2.addMustExistInConnection(relation1, keyName, key.name, connectionType); // creates MEI connection
    });
}

function getAllNeighborsOfRelation(relation2: Relation): RelationConnectionWrapper[] {
    const relationsRequiringPrimaryKey: RelationConnectionWrapper[] = [];
    const queue: Queue<RelationConnectionWrapper> = new Queue();
    const visited: Set<Relation> = new Set();
    relation2.connectsTo.forEach((neighbor) => {
        const RCW = new RelationConnectionWrapper(neighbor, relation2);
        queue.enqueue(RCW);
    });
    visited.add(relation2); // add own relation to visited set

    while (!queue.isEmpty()) { // simple BFS traversal
        const currentRelation = queue.dequeue();
        visited.add(currentRelation.relation); // add own relation to visited set
        relationsRequiringPrimaryKey.push(currentRelation);
        const neighbors = currentRelation.relation.connectsTo;
        for (const neighbor of neighbors) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.enqueue(new RelationConnectionWrapper(neighbor, currentRelation.relation));
            }
        }
    }
    return relationsRequiringPrimaryKey;
}

function addDataTypeToKey(originalKey: Attribute, newKey: Attribute, needsNotNull: boolean) {
    if (originalKey.datatype) { // new code to handle datatypes
        let datatype = originalKey.datatype;
        if (datatype.includes("AUTO_INCREMENT")) {
            datatype = datatype.replace(" AUTO_INCREMENT", "");
        }
        newKey.setDatatype(datatype);
    }
    if (needsNotNull) { // new code to handle NOT NULL FK
        newKey.setForeignKeyNotNull(true);
    }

}

function giveAttributeToNeighbors(relation1: Relation, key: Attribute, keyName: string, needsNotNull: boolean, relationsRequiringPrimaryKey: RelationConnectionWrapper[], connections: Connection[], recursive: boolean) {
    for (const rcw of relationsRequiringPrimaryKey) {
        const externalRelation = rcw.relation;
        const externalSource = rcw.source;

        const totalConnections = externalSource.connectsTo.filter(e => { return e == externalRelation; }).length;

        const filteredConnections: Connection[] = connections.filter((connection) => { // TODO: fix this linear search to be faster
            return connection.relation1.name === rcw.source.name;
        });

        const relationWeak = externalRelation.weak;
        const relationHasAttribute = externalRelation.getAttribute(keyName);
        const sourceHasAttribute = externalSource.getAttribute(keyName);
        const sourceWeak = externalSource.weak;

        let applyKey = false;
        if (sourceWeak && sourceHasAttribute) {
            applyKey = true;
        }
        // if (recursive) {
        //     applyKey = true;
        // }
        // if (!relationWeak && !sourceWeak) { // this is to pass doubleLinkRecursiveForeignKeyInheritanceNonWeak
        //     applyKey = false;
        // }
        /**
         * exclusive recursion check
         * this is to check recursionTest and doubleLinkRecursion
         * what this does is basically check if this is an instance where:
         *      is the source weak while the relation isnt?
         *      is the relation weak while the source isnt? 
         */
        // if (recursive && (sourceWeak !== relationWeak)) {
        //     applyKey = false;
        // }


        if (applyKey && !relationHasAttribute) {
            console.log(`${externalRelation.name} is inheriting | ${keyName} | key from ${externalSource.name} which originates from ${relation1.name}`);
            const externalForeignKeyAttribute = new Attribute(keyName, externalRelation.weak, true, externalSource, false);
            addDataTypeToKey(key, externalForeignKeyAttribute, needsNotNull);
            externalRelation.addAttribute(externalForeignKeyAttribute);
            externalRelation.addMustExistInConnection(externalSource, keyName, keyName, filteredConnections[0].connectionType); // TODO: re take a look at this
        } else { // another check made to see if theres any extra total connections
            // console.log(`${externalRelation.name} was blocked from inheriting | ${keyName} | key from ${externalSource.name} which originates from ${relation1.name}`);
            if (totalConnections > 1) { // if we have a dually linked relation
                for (let i = 1; i < totalConnections; i++) {
                    const linkedKeyName = `${keyName}_${i}`;

                    if (relationHasAttribute || sourceHasAttribute) {
                        // if (relationHasAttribute) {
                        // console.warn(`${linkedKeyName}: A doubly connected relation's attribute might already exist. [2]`);
                    } else {
                        const externalForeignKeyAttribute = new Attribute(linkedKeyName, externalRelation.weak, true, externalSource, false);
                        externalRelation.addAttribute(externalForeignKeyAttribute);
                        externalRelation.addMustExistInConnection(externalSource, linkedKeyName, keyName, filteredConnections[0].connectionType); // TODO: re take a look at this
                        break; // break so it only fills one
                    }
                }
            }
        }
    }
}

function setOneToManyConnection(relation1: Relation, relation2: Relation, ignoreForeignKeys: boolean = false, isIdentifying: boolean = true, manyToMany: boolean = false, needsNotNull: boolean = false, connectionType: string, connections: Connection[]) {
    let recursive = false;
    if (relation1 === relation2) {
        recursive = true;
    }
    // console.log(connectionType);
    const primaryKeys = relation1.getPrimaryKeys(); // primary keys of relation 1
    // console.log(`${relation1.name}: ${(() => {
    //     const rlnames: string[] = [];
    //     relation1.connectsTo.forEach((r) => rlnames.push(r.name));
    //     return rlnames.join(", ");
    // })()}`);
    const isRelation2Weak = relation2.weak;

    const relationsRequiringPrimaryKey: RelationConnectionWrapper[] = getAllNeighborsOfRelation(relation2);

    console.log(`${relation1.name} -> ${relation2.name}: ${relationsRequiringPrimaryKey}`);


    let totalConnections = 0;
    for (const relationConnection of relation1.connectsTo) {
        if (relation2 == relationConnection) {
            totalConnections++;
        }
    }


    for (const primaryKey of primaryKeys) {
        let applyWeakness = isRelation2Weak;
        let keyName = primaryKey[1].name;
        if (recursive) {
            keyName += "_" + relation1.name;
        }

        const attributeAlreadyExists = relation2.getAttribute(keyName);
        if (!attributeAlreadyExists) {
            const foreignKeyAttribute = new Attribute(keyName, applyWeakness, true, relation1, true);
            addDataTypeToKey(primaryKey[1], foreignKeyAttribute, needsNotNull);
            relation2.addAttribute(foreignKeyAttribute);
            relation2.addMustExistInConnection(relation1, keyName, primaryKey[1].name, connectionType);
            giveAttributeToNeighbors(relation1, primaryKey[1], keyName, needsNotNull, relationsRequiringPrimaryKey, connections, recursive);
        } else {
            // console.warn(`${colorString(`${keyName} already exists in ${relation2.name}`, 255, 0, 0)}`);
            if (totalConnections > 1) { // if we have a dually linked relation
                for (let i = 1; i < totalConnections; i++) {
                    const linkedKeyName = `${keyName}_${i}`;
                    if (relation2.getAttribute(linkedKeyName)) {
                        // console.warn(`${linkedKeyName}: A doubly connected relation's attribute might already exist. [1]`);
                    } else {
                        const foreignKeyAttribute = new Attribute(linkedKeyName, applyWeakness, true, relation1, true);
                        addDataTypeToKey(primaryKey[1], foreignKeyAttribute, needsNotNull);
                        relation2.addAttribute(foreignKeyAttribute);
                        relation2.addMustExistInConnection(relation1, linkedKeyName, primaryKey[1].name, connectionType);
                        giveAttributeToNeighbors(relation1, primaryKey[1], linkedKeyName, needsNotNull, relationsRequiringPrimaryKey, connections, recursive);
                        break; // break so it only fills one
                    }
                }
            } else {
                // console.log('procced');
            }
        }
        // console.log(connections[0])
    }
}


// function setManyToManyConnection(relation1: Relation, relation2: Relation, extraAttributes: Attribute[]): Relation {
//     let newRelation = new Relation(relation1.name + "_" + relation2.name, [])
//     setOneToManyConnection(relation1, newRelation, true, true, true, false, Cardinality.ONE_TO_MANY_ONE)
//     setOneToManyConnection(relation2, newRelation, true, true, true, false, Cardinality.ONE_TO_MANY_ONE)
//     newRelation.weak = true
//     return newRelation
// }


function buildRelations(relations: any): Map<String, Relation> {
    let rls = new Map<String, Relation>();
    for (let i in relations) {
        let newRelation = new Relation(i, []);
        let attributes = relations[i]["attributes"];
        // let recursiveAttributes = relations[i]["recursive"]
        // 5/16/26 amt of PKS for associative entity tracking
        let primaryKeys = 0;
        for (let a in attributes) {
            let identifierBoolean = attributes[a];
            if (identifierBoolean == true) {
                primaryKeys++;
            }
            let newAttribute = new Attribute(a, identifierBoolean, false, null, true);
            if (relations[i]["datatypes"]) { // new code to handle explicit data types
                if (relations[i]["datatypes"][a]) {
                    newAttribute.setDatatype(relations[i]["datatypes"][a]);
                }
            }
            newRelation.addAttribute(newAttribute);
        }

        if (relations[i]["recursive"]) {
            let recursiveAttributes = relations[i]["recursive"];
            for (let rA in recursiveAttributes) {
                if (newRelation.getAttribute(rA)) {
                    // this sets the relation custom name
                    newRelation.getAttribute(rA)?.setRecursiveName(recursiveAttributes[rA]);
                } else {
                    throw new Error(`${rA} is not mapped to a valid attribute in the relation`);
                }
            }
        }

        if (relations[i]["weak"]) {
            newRelation.weak = true;
            if (primaryKeys == 0) {
                console.log(colorString(`${newRelation.name} is an ASSOCIATIVE entity`, 0, 0, 255));
                newRelation.isAssociativeEntity = true;
            }
        }
        rls.set(i, newRelation);
    }
    return rls;
}

function buildConnections(connections: any, relations: Map<String, Relation>): Connection[] {
    let cctns: Connection[] = [];
    for (let i in connections) {
        let c = connections[i];
        // console.log(c);
        const relation1 = relations.get(c[0]);
        const relation2 = relations.get(c[1]);

        if (relation1 == undefined) {
            throw new Error("There is no relation named " + c[0]);
        } else if (relation2 == undefined) {
            throw new Error("There is no relation named " + c[1]);
        }

        relation1.instantiateConnection(relation2);

        let newConnection = new Connection(
            relation1,
            relation2,
            c[2],
        );

        cctns.push(newConnection);
    }
    return cctns;
}


// figure out a better way to do this (hashmap?)
const relationshipConnectionsTable: any = {
    // ----------------------1:1--------------------------
    "ONE_TO_ZERO": { flipped: false, ignFK: false, isID: true, MtM: false, nNN: true },
    "ONE_TO_ZERO_NID": { flipped: false, ignFK: false, isID: false, MtM: false, nNN: true },
    // ----------------------1:M-------------------------
    "ZERO_TO_MANY_ZERO": { flipped: false, ignFK: false, isID: true, MtM: false, nNN: false },
    "ZERO_TO_MANY_ONE": { flipped: false, ignFK: false, isID: true, MtM: false, nNN: false },
    "ONE_TO_MANY_ZERO": { flipped: false, ignFK: false, isID: true, MtM: false, nNN: true },
    "ONE_TO_MANY_ONE": { flipped: false, ignFK: false, isID: true, MtM: false, nNN: true },
    "ZERO_TO_MANY_ZERO_NID": { flipped: false, ignFK: false, isID: false, MtM: false, nNN: false },
    "ZERO_TO_MANY_ONE_NID": { flipped: false, ignFK: false, isID: false, MtM: false, nNN: false },
    "ONE_TO_MANY_ZERO_NID": { flipped: false, ignFK: false, isID: false, MtM: false, nNN: true },
    "ONE_TO_MANY_ONE_NID": { flipped: false, ignFK: false, isID: false, MtM: false, nNN: true },
};
function setConnection(relation1: Relation, relation2: Relation, connectionType: string, connections: Connection[]) {
    if (connectionType === Cardinality.SUPER_TO_SUBTYPE) {
        // setSubtypeRelationConnection(relation1, relation2, "placeholder")
        throw new Error("subtype is not implemented yet");
    } else if (relationshipConnectionsTable[connectionType] !== null) {
        const conn = relationshipConnectionsTable[connectionType];
        // if (conn.flipped) {
        //     [relation1, relation2] = [relation2, relation1]
        // }
        setOneToManyConnection(
            relation1,
            relation2,
            conn.ignFK,
            conn.isID,
            conn.MtM,
            conn.nNN,
            connectionType,
            connections
        );
    } else {
        throw new Error("this connection type does not exist");
    }
}

function sortRelationsByPriorityOrder(relations: Map<String, Relation>): Map<String, Relation> {
    const sortedRelations = new Map<String, Relation>();
    const relationSet: Set<Relation> = new Set();
    const circularDependentRelations: Set<Relation> = new Set();
    while (!(relationSet.size == relations.size)) {
        for (const r of relations) {
            const relation = r[1];
            console.log(`-- attempting to place ${relation.name}`);
            const mei = relation.mustExistIn;
            if (!relationSet.has(relation)) {
                if (mei.length > 0) {
                    let pushable = true;
                    let isCirc = false;
                    const otherRelationsItNeeds: Set<Relation> = new Set();
                    for (const meiConnection of mei) {
                        const meiRelation = meiConnection.relationConnection;
                        if (!relationSet.has(meiRelation) && relation !== meiRelation) {
                            pushable = false;
                            console.log(`!! \t blocked ${relation.name} since it needs ${meiRelation.name}`);
                            otherRelationsItNeeds.add(meiRelation);
                            // break; // skip if it needs to connect to a relation that isn't placed yet
                        }
                        for (const meiOfmeiConnection of meiRelation.mustExistIn) {
                            const meiOfmeiRelation = meiOfmeiConnection.relationConnection;
                            if (
                                meiOfmeiRelation === relation
                                &&
                                meiRelation !== relation
                            ) {
                                circularDependentRelations.add(relation);
                                // otherRelationsItNeeds.push(meiRelation);
                                isCirc = true;
                                console.log(`!! \t blocked ${relation.name} since it is circular dependent with ${meiRelation.name}`);
                                pushable = false;
                            }
                        }
                    }
                    for (const circRelation of circularDependentRelations) {
                        if (isCirc) {
                            otherRelationsItNeeds.delete(circRelation);
                        } else {
                            if (relationSet.has(circRelation)) {
                                otherRelationsItNeeds.delete(circRelation);
                            }
                        }
                    }
                    if (otherRelationsItNeeds.size === 0) {
                        pushable = true;
                    }
                    if (pushable && !relationSet.has(relation)) {
                        console.log(`^^ placed ${relation.name} [1]`);
                        relationSet.add(relation);
                    }
                } else {
                    console.log(`^^ placed ${relation.name} [2]`);
                    relationSet.add(relation);
                }
            }
        }
        console.log(`Current Placed Relations: ${[...relationSet].map((r) => r.name).join(" ")
            }`);
    }
    for (const r of relationSet) {
        sortedRelations.set(r.name, r);
    }
    return sortedRelations;

}

export function transpose(rls: Object, cctns: string[][] | any[], displayRelations: boolean = true) {
    const relations = buildRelations(rls);
    const connections = buildConnections(cctns, relations);
    connections.forEach(c => {
        if (c.connectionType == "MANY_TO_MANY") {
            // let newRelation = setManyToManyConnection(c.getRelation1(), c.getRelation2(), [])
            // relations.set(newRelation.name, newRelation)
            throw new Error("many to many not implemented yet");
        } else {
            setConnection(c.getRelation1(), c.getRelation2(), c.connectionType, connections);
        }
    });
    if (displayRelations) {
        console.log("-----------------------------------------------------------------------------------");
        relations.forEach(r => {
            console.log(r.toString());
        });
        // console.log("in order:");
        // const sortedRelations = sortRelationsByPriorityOrder(relations);
        // sortedRelations.forEach(r => {
        //     console.log(r.toString());
        // });
    }
    return relations;
}



function relation_to_sql(relations: Map<String, Relation>) {
    console.log("-----------------------------------------------------------------------------------");
    console.log(colorString("SET FOREIGN_KEY_CHECKS = 0;", 255, 0, 0));
    // relations.forEach(r => {
    //     console.log(`DROP TABLE IF EXISTS ${r.name.toLowerCase()};`)
    // })
    relations.forEach(r => {
        let createStatement = `${colorString("CREATE TABLE", 0, 155, 255)} ${colorString(r.name.toLowerCase(), 255, 255, 255)} (`;
        let stringArray: string[] = [];
        let displayedFKComment = false;
        r.getAttributes().forEach(a => {
            let defaultString = `\n    ${a.name} `;
            if (a.datatype) {
                defaultString += colorString(a.datatype, 100, 241, 153);
            } else {
                defaultString += "___________";
            }
            if (a.isForeignKey() && !displayedFKComment) {
                stringArray.push(`\n\n    ${colorString("# ----[ FOREIGN KEYS ]----", 188, 20, 34)}`);
                displayedFKComment = true;
            }
            if (a.isForeignKey() && !a.isIdentifier() && a.foreignKeyNotNULL == true) { // if FK and NOT PK and if it is signified from a 1 on the ER diagram, Not Null is required.
                defaultString += colorString(" NOT NULL", 255, 40, 40);
            }

            stringArray.push(defaultString);
        });
        stringArray.push(`\n\n    ${colorString("# ----[ CONSTRAINTS ]----", 188, 20, 34)}`);
        let pks: string[] = []; // primary key names

        r.getAttributes().forEach(a => {
            if (a.isIdentifier()) {
                pks.push(a.name);
            }
        });


        if (pks.length > 0) {
            let defaultString = `\n    ${colorString("CONSTRAINT", 0, 155, 255)} ${r.name.toLowerCase()}_pk ${colorString("PRIMARY KEY", 187, 0, 255)} (${pks.join(", ")})`;
            stringArray.push(defaultString);
        }

        let meiMap = new Map<String, Map<String, String>[]>();

        r.mustExistIn.forEach(m => {
            let attributeName = m.attributeName;
            let referenceName = m.attributeName;
            if (m.mainPKNameRecursive !== undefined) {
                referenceName = m.mainPKNameRecursive;
            }
            let relationName = m.relationConnection.name;
            if (!meiMap.has(relationName)) {
                meiMap.set(relationName, []);
            }
            let referenceObject = new Map();
            referenceObject.set("attributeName", attributeName);
            referenceObject.set("referenceName", referenceName);
            meiMap.get(relationName)?.push(referenceObject);
        });

        meiMap.forEach((params, attribute) => {
            let attributeNames = [];
            let referenceNames = [];
            for (let reference of params) {
                attributeNames.push(reference.get("attributeName"));
                referenceNames.push(reference.get("referenceName"));
            }
            let defaultString = `\n    ${colorString("CONSTRAINT", 0, 155, 255)} ${r.name.toLowerCase()}_${attribute.toLocaleLowerCase()}_fk ${colorString("FOREIGN KEY", 210, 210, 23)} (${attributeNames.join(", ")}) ${colorString("REFERENCES", 210, 210, 23)} ${attribute.toLocaleLowerCase()} (${referenceNames.join(", ")})`;
            // defaultString += `\n        ${colorString("ON UPDATE CASCADE", 255, 255, 255)}`
            // defaultString += `\n        ${colorString("ON DELETE CASCADE", 255, 255, 255)}`
            stringArray.push(defaultString);
        });
        createStatement += stringArray.join(",");
        createStatement += `\n)`;
        if (tableCreationEngineCharsetString !== "") {
            createStatement += " " + colorString(tableCreationEngineCharsetString, 192, 0, 0);
        }
        createStatement += ";";
        console.log(createStatement);
    });
    console.log(colorString("SET FOREIGN_KEY_CHECKS = 1;", 255, 0, 0));
}



const CardinalityPlantUML: any = {
    // ----------------------1:1--------------------------
    "ONE_TO_ZERO": "||--o|",
    "ONE_TO_ZERO_NID": "||..o|",
    // ----------------------1:M-------------------------
    "ZERO_TO_MANY_ZERO": "|o--o{",
    "ZERO_TO_MANY_ONE": "|o--|{",
    "ONE_TO_MANY_ZERO": "||--o{",
    "ONE_TO_MANY_ONE": "||--|{",
    "ZERO_TO_MANY_ZERO_NID": "|o..o{",
    "ZERO_TO_MANY_ONE_NID": "|o..|{",
    "ONE_TO_MANY_ZERO_NID": "||..o{",
    "ONE_TO_MANY_ONE_NID": "||..|{",
};


function plantUML(noFKS: boolean = true, transposed_relations: Map<String, Relation>) {
    let connections: any[] = [];
    let stringArray: string[] = [];
    transposed_relations.forEach((relation) => {
        // console.log(relation.name)
        let primaryKeys: Attribute[] = [];
        let otherAttributes: Attribute[] = [];

        relation.getAttributes().forEach((attribute) => {
            if (attribute.isForeignKey() && noFKS) return;
            if (attribute.isIdentifier()) {
                primaryKeys.push(attribute);
            } else {
                otherAttributes.push(attribute);
            }
        });
        // console.log(primaryKeys)
        let objectString = "";
        objectString += `object ${relation.name} {` + `\r\n`;
        if (primaryKeys.length == 0) {
            objectString += `\r\n`;
        } else {
            primaryKeys.forEach((pk) => {
                objectString += `    ${pk.toString()}` + `\r\n`;
            });
        }
        objectString += `    --\r\n`;

        if (otherAttributes.length == 0) {
            objectString += `\r\n`;
        } else {
            otherAttributes.forEach((a) => {
                objectString += `    ${a.toString()}` + `\r\n`;
            });
        }

        objectString += "}" + "\r\n";
        // console.log(objectString)

        stringArray.push(objectString);
        let meiSet = new Set<Relation>();
        let pkNames = new Set<string>();
        relation.mustExistIn.forEach((mei) => {
            // console.log(mei.mainPKNameRecursive)
            // extra check for dually linked relations
            if (!meiSet.has(mei.relationConnection) || (meiSet.has(mei.relationConnection) && pkNames.has(mei.mainPKNameRecursive as string))) {
                connections.push(
                    [
                        mei.relationConnection.name,
                        relation.name,
                        mei.connectionType
                    ]
                );
                meiSet.add(mei.relationConnection);
                pkNames.add(mei.mainPKNameRecursive || "null");
            }

        });

    });

    connections.forEach((conn) => {
        if (conn[2] === Cardinality.SUPER_TO_SUBTYPE) {
            stringArray.push(`${conn[0]} -- ${conn[1]} : is-a` + `\r\n`);
        } else {
            stringArray.push(`${conn[0]} ${CardinalityPlantUML[conn[2]]} ${conn[1]}` + `\r\n`);
        }
    });
    console.log(stringArray.join(""));

}


export async function setRelations(filename: string) {
    try {
        const response = await fs.readFile(filename, 'utf8');
        const items = JSON.parse(response);
        let Relations = items.Relations;
        let Connections = items.Connections;
        let QueryString = items.Query || "";
        return [Relations, Connections, QueryString];
    } catch (error) {
        throw new Error("Error. Filename incorrect, or formatting is incorrect.");
    }
}

function createJoin(relation1: Relation | undefined, relation2: Relation | undefined, flipped: boolean, superflipped: boolean = false): string {
    let meiMap = new Map<String, Map<String, String>[]>();
    let found = false;

    if (flipped) {
        [relation1, relation2] = [relation2, relation1];
    }

    relation2?.mustExistIn.forEach(m => {
        if (m.relationConnection === relation1) {
            found = true;
            let attributeName = m.attributeName;
            let referenceName = m.attributeName;
            if (m.mainPKNameRecursive !== undefined) {
                referenceName = m.mainPKNameRecursive;
            }
            let relationName = m.relationConnection.name;
            if (!meiMap.has(relationName)) {
                meiMap.set(relationName, []);
            }
            let referenceObject = new Map();
            referenceObject.set("attributeName", attributeName);
            referenceObject.set("referenceName", referenceName);
            meiMap.get(relationName)?.push(referenceObject);
        }
    });
    if (!found) {
        throw new Error("Cannot join as relation1 does not connect to relation2.");
    }
    const joinOn: string[] = [];
    if (superflipped) {
        [relation1, relation2] = [relation2, relation1];
    }
    meiMap.forEach((params, attribute) => {
        for (let map of params) {
            joinOn.push(`${colorString(relation1?.name, 255, 255, 0)}.${map.get("referenceName")} = ${colorString(relation2?.name, 255, 255, 0)}.${map.get("attributeName")}`);
        }
    });
    return `${colorString("JOIN", 0, 0, 192)} ${colorString(relation2?.name, 255, 255, 0)} ${colorString("ON", 0, 0, 192)} ${joinOn.join(` ${colorString("AND", 0, 0, 192)} `)}`;
}

function createStatement(transposed_relations: Map<String, Relation>, input: string) {
    const relations = input.split(" > ");
    relations.forEach((r) => {
        if (!transposed_relations.has(r)) {
            throw new Error(r + " relation does not exist.");
        }
    });
    const statement: { mainRelation: string, select: Set<string>, joins: string[]; } = {
        mainRelation: "",
        select: new Set<string>(),
        joins: []
    };
    function pushKeys(r: Relation, statement: { mainRelation: string, select: Set<string>, joins: string[]; }) {
        for (const pk of r.getPrimaryKeys()) {
            statement.select.add(`${colorString(r.name, 255, 255, 0)}.${pk[1].name}`);
        }
    }
    const joined: Set<Relation> = new Set<Relation>();
    for (let i = 0; i < relations.length - 1; i++) {
        const r1 = transposed_relations.get(relations[i]);
        const r2 = transposed_relations.get(relations[i + 1]);
        if (!r1) { throw new Error(relations[i] + " does not exist."); }
        if (!r2) { throw new Error(relations[i + 1] + " does not exist."); }
        let flipped = false;
        let superflipped = false;
        try {
            statement.joins.push(createJoin(r1, r2, false));
            joined.add(r2);
        } catch {
            try {
                if (joined.has(r1)) {
                    statement.joins.push(createJoin(r1, r2, true, true));
                    superflipped = true;
                } else {
                    statement.joins.push(createJoin(r1, r2, true));

                }
                joined.add(r2);
                flipped = true;
            } catch (err: any) {
                throw new Error(err?.message);
            }
        }
        // console.log([...joined].forEach(e => console.log(e.name)))
        let mainRelation = r1;
        if (!statement.mainRelation) {
            if (!flipped) {
                statement.mainRelation = colorString(r1.name, 255, 255, 0);
            } else {
                statement.mainRelation = colorString(r2.name, 255, 255, 0);
            }
        }
        if (!r1.isSubType() && !r1.weak) {
            pushKeys(r1, statement);
        }
        if (!r2.isSubType() && !r2.weak) {
            pushKeys(r2, statement);
        }
        if (r1 == r2) {
            for (const attribute of mainRelation.getAttributes()) {
                if (attribute[1].obtainedFrom && attribute[1].obtainedFrom === r1) {
                    statement.select.add(`${colorString(mainRelation.name.toString(), 255, 255, 0)}.${attribute[1].name}`);
                }
            }
        }
    }
    let selectStatement = `${colorString("SELECT", 0, 0, 192)} ${[...statement.select].join(", ")}\n${colorString("FROM", 0, 0, 192)} ${statement.mainRelation}\n${statement.joins.join("\n")};`;
    console.log(selectStatement);
}

async function loadRelations(filename: string) {
    const [Relations, Connections, Query] = await setRelations(filename);
    const transposedRelations = transpose(Relations, Connections);
    // plantUML(false, transposedRelations)
    relation_to_sql(sortRelationsByPriorityOrder(transposedRelations));
    if (Query) {
        console.log("---------------------------------------------")
        createStatement(transposedRelations, Query)
    }
}

if (import.meta.filename === resolve(process.argv[1])) {
    // console.log('Running as the main (parent) script');
    const args = process.argv.at(2) as string;
    loadRelations(args);
}
