import { Relation } from "./erClasses.ts";
import { setRelations, transpose } from "./transposer.ts";

async function setup(filename: string): Promise<Map<String, Relation>> {
    const [Relations, Connections, Query] = await setRelations(filename);
    const transposedRelations = transpose(Relations, Connections, true);
    return transposedRelations;
}

const tests: {
    [key: string]: {
        func: () => Promise<boolean>;
    };
} = {
    "simple": {
        "func": async () => {
            const relations = await setup("test-schemas/simple.json");
            const b = relations.get("B") as Relation;
            // check if a exists in relation B as a FK without inheriting PK
            if (b.getAttribute("a") !== undefined && b.getAttribute("a")?.isForeignKey() && !b.getAttribute("a")?.isIdentifier()) {
                return true;
            }
            return false;
        }
    },
    "simpleWeak": {
        "func": async () => {
            const relations = await setup("test-schemas/simpleWeak.json");
            const b = relations.get("B") as Relation;
            // check if a exists in relation B as a FK while also inheriting PK
            if (b.getAttribute("a") !== undefined && b.getAttribute("a")?.isForeignKey() && b.getAttribute("a")?.isIdentifier()) {
                return true;
            }
            return false;
        }
    },
    "foreignKeyInheritance": {
        "func": async () => {
            const relations = await setup("test-schemas/foreignKeyInheritance.json");
            const c = relations.get("C") as Relation;
            if (c.getAttribute("a") !== undefined) {
                return false;
            }
            return true;
        }
    },
    "associativeEntity": {
        "func": async () => {
            const relations = await setup("test-schemas/associativeEntity.json");
            const b = relations.get("B") as Relation;
            let aInB = b.getAttribute("a");
            let cInB = b.getAttribute("c");
            if (!aInB || !cInB) {
                return false;
            }
            if (
                !(aInB.isForeignKey() && aInB.isIdentifier())
                &&
                !(cInB.isForeignKey() && cInB.isIdentifier())
            ) {
                return false;
            }
            return true;
        }
    },
    "associativeEntityInheritance": {
        "func": async () => {
            const relations = await setup("test-schemas/associativeEntityInheritance.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            let aInD = d.getAttribute("a");
            let cInD = d.getAttribute("c");
            if (!(aInD && cInD)) {
                return false;
            }
            return true;
        }
    },
    "associativeEntityInheritanceAlteredOrder": {
        "func": async () => {
            const relations = await setup("test-schemas/associativeEntityInheritanceAlteredOrder.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            let aInD = d.getAttribute("a");
            let cInD = d.getAttribute("c");
            if (!(aInD && cInD)) {
                return false;
            }
            return true;
        }
    },
    "recursionTest": {
        "func": async () => {
            const relations = await setup("test-schemas/recursionTest.json");
            const a = relations.get("A") as Relation;
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            // if ()
            if (!a.getAttribute("a_A")) {
                return false;
            }
            if (b.getAttribute("a_A")) {
                return false;
            }
            if (d.getAttribute("a_A")) {
                return false;
            }
            // console.log()
            const aMei = b.mustExistIn.filter(e => { return e.attributeName === "a"; })[0];
            // const bMei = b.mustExistIn.filter(e => { return e.attributeName === "a_A"; })[0];
            // const dMei = d.mustExistIn.filter(e => { return e.attributeName === "a_A"; })[0];
            if (aMei.mainPKNameRecursive !== "a") {
                return false;
            }
            // if (bMei.mainPKNameRecursive !== "a_A") {
            //     return false;
            // }
            // if (dMei.mainPKNameRecursive !== "a_A") {
            //     return false;
            // }
            return true;

        }
    },
    "doubleLink": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLink.json");
            const a = relations.get("A") as Relation;
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!b.getAttribute("a_1")) {
                return false;
            }
            if (!d.getAttribute("a_1")) {
                return false;
            }
            return true;

        }
    },
    "doubleLinkAlteredOrder": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLinkAlteredOrder.json");
            const a = relations.get("A") as Relation;
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!b.getAttribute("a_1")) {
                return false;
            }
            if (!d.getAttribute("a_1")) {
                return false;
            }
            return true;

        }
    },
    "doubleLinkRecursion": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLinkRecursion.json");
            const a = relations.get("A") as Relation;
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!a.getAttribute("a_A_1")) {
                return false;
            }
            if (b.getAttribute("a_A_1")) { // these are not supposed to exist because its an FK in the main relation
                return false;
            }
            if (d.getAttribute("a_A_1")) {
                return false;
            }
            // if (!d.getAttribute("a_1")) {
            //     return false;
            // }
            return true;

        }
    },
    "doubleLinkForeignKeyInheritance": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLinkForeignKeyInheritance.json");
            const c = relations.get("C") as Relation;
            if (c.getAttribute("a_1") !== undefined) {
                return false;
            }
            return true;
        }
    },
    "doubleLinkForeignKeyInheritanceNonWeak": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLinkForeignKeyInheritanceNonWeak.json");
            const c = relations.get("C") as Relation;
            if (c.getAttribute("a_1") !== undefined) {
                return false;
            }
            return true;
        }
    },
    "doubleLinkRecursiveForeignKeyInheritanceNonWeak": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleLinkRecursiveForeignKeyInheritanceNonWeak.json");
            const c = relations.get("C") as Relation;
            if (c.getAttribute("a_A") !== undefined) {
                return false;
            }
            if (c.getAttribute("a_A_1") !== undefined) {
                return false;
            }
            return true;
        }
    },
    "complex": {
        "func": async () => {
            const relations = await setup("test-schemas/complex.json");
            const f = relations.get("F") as Relation;
            if (f.getAttribute("a_1") === undefined) { // it needs to inherit it from B's double link
                return false;
            }
            if (f.getAttribute("c_1") === undefined) { // it needs to inherit it from B's double link
                return false;
            }
            if (f.getAttribute("f_F") === undefined) { // it needs to inherit from recursion
                return false;
            }
            return true;
        }
    },
    "realWorldExample": {
        "func": async () => {
            const relations = await setup("test-schemas/realWorldExample.json");
            const contact = relations.get("CONTACT") as Relation;
            const coworker = relations.get("CO_WORKER") as Relation;
            const friend = relations.get("FRIEND") as Relation;
            if (!contact.getAttribute("company_name")) {
                return false;
            }
            if (coworker.getAttribute("company_name")) {
                return false;
            }
            if (friend.getAttribute("company_name")) {
                return false;
            }

            return true;
        }
    },
    "doubleWeakPass": {
        "func": async () => {
            const relations = await setup("test-schemas/doubleWeakPass.json");
            const b = relations.get("D") as Relation;
            const d = relations.get("D") as Relation;
            if (b.getAttribute("c")) {
                return false;
            }
            if (d.getAttribute("c")) {
                return false;
            }
            return true;
        }
    },
    "recursiveDoubleWeakPass": {
        "func": async () => {
            const relations = await setup("test-schemas/recursiveDoubleWeakPass.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (b.getAttribute("a_A_1")) {
                return false;
            }
            if (b.getAttribute("c")) {
                return false;
            }
            if (d.getAttribute("c")) {
                return false;
            }
            return true;
        }
    },
    "tripleLink": {
        "func": async () => {
            const relations = await setup("test-schemas/tripleLink.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!b.getAttribute("a_1") || !b.getAttribute("a_2")) {
                return false;
            }
            if (!d.getAttribute("a_1") || !d.getAttribute("a_2")) {
                return false;
            }
            return true;
        }
    },
    "tripleLinkAlteredOrder": {
        "func": async () => {
            const relations = await setup("test-schemas/tripleLinkAlteredOrder.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!b.getAttribute("a_1") || !b.getAttribute("a_2")) {
                return false;
            }
            if (!d.getAttribute("a_1") || !d.getAttribute("a_2")) {
                return false;
            }
            return true;
        }
    },
    "tripleLinkAlteredOrderNonWeak": {
        "func": async () => {
            const relations = await setup("test-schemas/tripleLinkAlteredOrderNonWeak.json");
            const b = relations.get("B") as Relation;
            const d = relations.get("D") as Relation;
            if (!b.getAttribute("a_1") || !b.getAttribute("a_2")) {
                return false;
            }
            if (d.getAttribute("a_1") || d.getAttribute("a_2")) {
                return false;
            }
            return true;
        }
    }
};

const testsPassing: { [key: string]: string; } = {};
const testsAmount = Object.entries(tests).length;
let testsPassed = 0;
for (const test in tests) {
    const testObject = tests[test];
    console.log("---------------------------------------------------------------------------------------");
    console.log(`!!! running: ${test}`);
    let passed = false;
    try {
        passed = await testObject["func"]();
    } catch (e) {
        console.error(`!!!!!!!! major error happened running ${test}, ${e}`);
    }
    console.log("-----------------------------------------------------------------------------------");
    if (passed) {
        console.log(`!!! ${test} passes`);
        testsPassed++;
    } else {
        console.error(`!!! ${test} does not pass`);
    }
    testsPassing[test] = (passed) ? "Passed" : "Failed";
}

console.log(testsPassing);
console.log(
    (testsPassed == testsAmount)
        ?
        "All tests pass!"
        :
        `${Object.entries(testsPassing).filter(t => { return t[1] === "Failed"; }).join("\n")}`
);
// tests.foreignKeyInheritance.func()
// tests.doubleLinkAlteredOrder.func()
