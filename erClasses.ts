export class MustExistInConnection {
    public relationConnection;
    public attributeName;
    public mainPKNameRecursive: string | undefined;
    public connectionType: string | undefined;
    constructor(relation: Relation, attributeName: string, connectionType: string | undefined) {
        this.relationConnection = relation;
        this.attributeName = attributeName;
        if (connectionType) {

            this.connectionType = connectionType
        }
    }
    setRecursive(attribute_string: string) {
        this.mainPKNameRecursive = attribute_string;
    }
}

export class Attribute {
    public name: string;
    public identifier: boolean;
    public foreignKey: boolean;
    public datatype?: string;
    public foreignKeyNotNULL = false;
    // 5/15/26 new addition for custom set recursive attribute names
    public recursiveAttributeName?: string;
    // 5/23/26 obtained from attribute for foreigners
    public obtainedFrom: Relation | null;
    public isNative: boolean;
    constructor(name: string, identifierBoolean: boolean, foreignKeyBoolean: boolean, obtainedFrom: Relation | null = null, isNative: boolean) {
        this.name = name
        this.identifier = identifierBoolean
        this.foreignKey = foreignKeyBoolean
        this.obtainedFrom = obtainedFrom
        this.isNative = isNative
    }
    isIdentifier() {
        return this.identifier;
    }
    isForeignKey() {
        return this.foreignKey;
    }
    setIdentifier(boolean: boolean) {
        this.identifier = boolean
    }
    setForeignKey(boolean: boolean) {
        this.foreignKey = boolean
    }

    setForeignKeyNotNull(boolean: boolean) {
        this.foreignKeyNotNULL = boolean
    }

    setDatatype(dt: string) {
        this.datatype = dt
    }

    setRecursiveName(attributeName: string) {
        this.recursiveAttributeName = attributeName
    }
    isNativeAttribute(): boolean {
        return this.isNative
    }
    toString() {
        let id = ""
        if (this.isIdentifier() || this.isForeignKey()) {
            let b = []
            if (this.isIdentifier()) { b.push("PK") }
            if (this.isForeignKey()) { b.push("FK") }
            id = " <<" + b.join(", ") + ">>"
        }

        return `${this.name}` + id
    }

}

export class Relation {
    public name;
    private attributes = new Map<string, Attribute>();
    public mustExistIn: MustExistInConnection[] = []
    public weak: boolean = false;
    public isAssociativeEntity: boolean = false;

    public connectsTo: Relation[] = []

    private subTypeData = {
        "isSubType": false,
        "inheritedFrom": {}
    }


    constructor(name: string, attributesIterable: Attribute[]) {
        this.name = name;
        attributesIterable.forEach(element => {
            this.attributes.set(element.name, element)
        });
        // this.weak = false;
        // if (this.getPrimaryKeys().size == 0) {
        //     this.isAssociativeEntity = true
        // }
    }
    addMustExistInConnection(relationObject: Relation, identifierName: string, recursiveKey: string, connectionType: string | undefined) {
        let mei = new MustExistInConnection(relationObject, identifierName, connectionType)
        if (recursiveKey !== "null") {
            mei.setRecursive(recursiveKey)
        }
        this.mustExistIn.push(mei)
    }

    setSubType(boolean: boolean) {
        this.subTypeData.isSubType = boolean;
    }

    setInheritedFrom(relation: Relation) {
        this.subTypeData.inheritedFrom = relation;
    }

    isSubType() {
        return this.subTypeData.isSubType
    }
    getInheritedFrom() {
        return this.subTypeData.inheritedFrom
    }

    getAttributes() {
        return this.attributes
    }
    getAttribute(attribute_name: string): Attribute | undefined {
        let foundAttribute = null
        foundAttribute = this.attributes.get(attribute_name);
        return foundAttribute;

    }

    getPrimaryKeys() {
        let primaryKeys = new Map<string, Attribute>()
        this.attributes.forEach(attribute => {
            if (attribute.isIdentifier()) {
                primaryKeys.set(attribute.name, attribute)
            }
        })
        return primaryKeys
    }
    addAttribute(attribute: Attribute) { // attributeObject
        this.attributes.set(attribute.name, attribute)
    }
    removeAttribute(attribute_name: string) {
        let attributeObject = this.getAttribute(attribute_name)
        if (attributeObject) {
            let deleted = this.attributes.delete(attribute_name)
            if (!deleted) {
                throw new Error("Attempted to remove but was not found.")
            }
            return attributeObject;
        }
    }

    instantiateConnection(relation2: Relation) {
        this.connectsTo.push(relation2)
    }

    toString() {
        let arr: string[] = []
        this.attributes.forEach(element => {
            arr.push(element.toString())
        })
        let mei = ""
        if (this.mustExistIn.length > 0) {
            mei += "\n\t"
            let meiMap = new Map<String, Map<String, String>[]>()
            // 5/15/26  must exist in new formatting (matches RIT standard)
            for (let m of this.mustExistIn) {
                let attributeName = m.attributeName
                let referenceName = m.attributeName
                if (m.mainPKNameRecursive !== undefined) {
                    referenceName = m.mainPKNameRecursive
                }
                let relationName = m.relationConnection.name
                if (!meiMap.has(relationName)) {
                    meiMap.set(relationName, [])
                }
                let referenceObject = new Map()
                referenceObject.set("attributeName", attributeName)
                referenceObject.set("referenceName", referenceName)
                meiMap.get(relationName)?.push(referenceObject)
            }

            // console.log(meiMap)
            let i = 0
            meiMap.forEach((params, attribute) => {
                let attributeNames = []
                let referenceNames = []
                for (let reference of params) {
                    attributeNames.push(reference.get("attributeName"))
                    referenceNames.push(reference.get("referenceName"))
                }
                mei += `${this.name}(${attributeNames.join(", ")}) mei ${attribute}(${referenceNames.join(", ")})`

                if (i < meiMap.size - 1) {
                    mei += "\n\t"
                }
                i++
            })
        }
        return this.name + "(" + arr.join(", ") + ")" + mei
    }

}

export class RelationConnectionWrapper {
    public relation: Relation
    public source: Relation
    constructor(relation: Relation, source: Relation) {
        this.relation = relation
        this.source = source
    }
    toString() {
        return `{ ${this.relation.name} from ${this.source.name} }`
    }
}

export class Connection {
    public relation1: Relation
    public relation2: Relation
    public connectionType: string
    constructor(relation1: Relation, relation2: Relation, connectionType: string) {
        this.relation1 = relation1;
        this.relation2 = relation2;
        this.connectionType = connectionType
    }
    getRelation1() {
        return this.relation1
    }
    getRelation2() {
        return this.relation2
    }
}
// 5/16/25 adding a queue data structure 
export class Queue<T> {
    private queueData: T[];
    private frontIndex;
    private backIndex;
    reset() {
        this.queueData = []; this.frontIndex = 0; this.backIndex = 0
    }
    constructor() {
        this.queueData = []
        this.frontIndex = 0
        this.backIndex = 0
    }

    emptyCheck() {
        if (this.isEmpty()) {
            throw new Error("Empty Queue.")
        }
    }

    enqueue(item: T): void {
        this.queueData.push(item)
        this.backIndex++
    }
    dequeue(): T {
        this.emptyCheck()
        const item = this.peek()
        this.queueData[this.frontIndex] = (null) as T // garbage collection?
        this.frontIndex++
        if (this.isEmpty()) {
            this.reset()
        }
        return item;

    }
    peek(): T {
        this.emptyCheck()
        return this.queueData[this.frontIndex]
    }
    isEmpty(): boolean {
        return this.size() == 0
    }
    size(): number {
        return this.backIndex - this.frontIndex
    }
    returnList(): T[] {
        return this.queueData
    }
}