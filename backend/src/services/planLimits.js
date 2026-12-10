const prisma = require('../config/database');

/**
 * Gets the active package for a restaurant, or the lowest sortOrder active package as default.
 */
async function getRestaurantPackage(restaurant) {
    if (restaurant && restaurant.package && restaurant.package.isActive) {
        return restaurant.package;
    }

    const restaurantId = typeof restaurant === 'object' ? restaurant.id : restaurant;
    if (restaurantId) {
        const fullRestaurant = await prisma.restaurant.findUnique({
            where: { id: restaurantId },
            include: { package: true }
        });
        if (fullRestaurant && fullRestaurant.package && fullRestaurant.package.isActive) {
            return fullRestaurant.package;
        }
    }

    // Default: Lowest sort_order active package
    const defaultPackage = await prisma.subscriptionPackage.findFirst({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' }
    });

    if (defaultPackage) {
        return defaultPackage;
    }

    // Absolute fallback
    return {
        id: 0,
        name: 'Basic',
        maxTables: 5,
        maxMenuItems: 30,
        maxStaff: 2,
        analyticsScope: 'daily'
    };
}

/**
 * Checks whether the restaurant is within its subscription plan limits for a given resource.
 * If exceeded, throws an error with status 402 and code 'PLAN_LIMIT'.
 * 
 * @param {object} restaurant - Restaurant object (must have id)
 * @param {string} resource - 'tables' | 'menuItems' | 'staff'
 */
async function assertWithinPlan(restaurant, resource) {
    const pkg = await getRestaurantPackage(restaurant);
    const limitMap = {
        tables: pkg.maxTables,
        menuItems: pkg.maxMenuItems,
        staff: pkg.maxStaff
    };

    const limit = limitMap[resource];
    if (limit === undefined) {
        return true;
    }

    let currentCount = 0;
    const restaurantId = restaurant.id;

    if (resource === 'tables') {
        currentCount = await prisma.table.count({
            where: { restaurantId, isActive: true }
        });
    } else if (resource === 'menuItems') {
        currentCount = await prisma.menuItem.count({
            where: { restaurantId }
        });
    } else if (resource === 'staff') {
        currentCount = await prisma.staff.count({
            where: { restaurantId, isActive: true }
        });
    }

    if (currentCount >= limit) {
        const error = new Error(`Paketiniz için ${resource} limiti (${limit}) aşıldı.`);
        error.status = 402;
        error.code = 'PLAN_LIMIT';
        error.resource = resource;
        error.limit = limit;
        throw error;
    }

    return true;
}

module.exports = {
    getRestaurantPackage,
    assertWithinPlan,
};
